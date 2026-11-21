/**
 * Wave 4 Grade 11–12 Writing skill lessons (`writing-g11`).
 *
 * Covers all 33 Grades 11–12 CCSS-ELA writing and language skills across
 * context-aware grammar, contested usage, hyphenation, specialist spelling,
 * and syntactic reception (L.11-12.1–L.11-12.3a), nuanced extended argument
 * (W.11-12.1–1e), cumulative disciplinary explanation (W.11-12.2–2f),
 * layered narrative craft (W.11-12.3–3e), purpose alignment, responsive
 * digital revision, and routine multi-course writing (W.11-12.4, 6, 10),
 * and adaptive research inquiry and literary/nonfiction evidence (W.11-12.7, 9–9b).
 *
 * Every lesson follows the 7-phase instructional arc with authentic Grades 11–12
 * drafts, editorial briefs, or source excerpts (`stimulus`), self-paced access,
 * honest digital recognition checks (R12), and observable composition rubrics.
 */

export const lessons = {
  // =========================================================================
  // SENTENCE CONSTRUCTION, USAGE & CONVENTIONS (7 skills)
  // =========================================================================

  "ccss.ela.l.11-12.1": {
    materials: "syntax diagnostic checklist, color-coded clause brackets, and a Grade 11 policy-brief draft packet",
    stimulus:
      "Municipal Transit Electrification Brief — Draft Excerpt\n(1) Retiring diesel articulated buses along the riverfront corridor reduce particulate exposure near three elementary schools. (2) Having reviewed the depot's transformer capacity, the evening charging schedule was staggered by municipal engineers to avoid peak utility tariffs. (3) The finance committee emphasized that battery leases, rather than upfront chassis purchases, preserve operating liquidity during the first five years. (4) Neither the regional transit authority nor its private maintenance contractors has finalized winter-range contingency routes.",
    teach:
      "At the college-preparatory level, grammatical command means tracking structural relationships across long, information-dense sentences rather than relying on surface proximity. In sentence 1 of the transit brief, the singular gerund subject 'Retiring diesel articulated buses' requires the singular verb 'reduces', not 'reduce' attracted by the nearby plural 'buses'. Sentence 2 introduces a dangling participial phrase: 'Having reviewed the depot's transformer capacity' must modify 'municipal engineers', not 'the evening charging schedule'. Meanwhile, sentences 3 and 4 show deliberate control: a parenthetical 'rather than' phrase does not alter the plural subject 'battery leases', and a 'neither ... nor' subject agrees with the nearer element, 'contractors', calling for 'have finalized' rather than 'has finalized'.",
    guided: {
      prompt: "In sentence 2 of the transit brief, which revision attaches the opening participial phrase to its logical actor without sacrificing formal concision?",
      choices: [
        "Having reviewed the depot's transformer capacity, municipal engineers staggered the evening charging schedule to avoid peak utility tariffs.",
        "Having reviewed the depot's transformer capacity, avoiding peak utility tariffs required staggering the evening charging schedule.",
        "After the depot's transformer capacity had been reviewed, the evening charging schedule was staggered to avoid utility tariffs.",
      ],
      correct: 0,
      hint: "Name the people who reviewed the transformer capacity immediately after the comma so the participial phrase modifies them directly.",
    },
    practice: {
      prompt: "Which diagnosis accounts for both subject-verb errors present in sentences 1 and 4 of the municipal transit draft?",
      choices: [
        "Sentence 1 needs a plural verb for 'buses', while sentence 4 needs a singular verb because 'neither' is always singular.",
        "Sentence 1 requires a singular verb for the gerund subject 'Retiring', while sentence 4 requires a plural verb matching the nearer subject 'contractors'.",
        "Sentence 1 should drop its gerund opening completely, while sentence 4 should replace 'nor' with 'and' to satisfy formal agreement rules.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each grammatical construction from a senior policy draft to the syntactic principle governing its accuracy.",
      pairs: [
        ["'Retiring aging buses reduces emissions.'", "Gerund phrase subject takes a singular verb"],
        ["'Battery leases, rather than grants, sustain reserves.'", "Intervening parenthetical phrase does not change subject number"],
        ["'Neither the director nor the analysts have signed.'", "Correlative 'neither ... nor' agrees with the nearer subject"],
        ["'Reviewing the tariff logs, analysts flagged spikes.'", "Participial modifier directly precedes the actor it describes"],
      ],
    },
    check: {
      prompt: "A writer drafts this follow-up sentence for the brief: 'The procurement memo warned the fleet director that his warranty calculation overlooked cold-weather degradation, which delayed board approval.' Which revision resolves both the ambiguous pronoun and broad 'which' reference?",
      choices: [
        "The procurement memo warned the fleet director that his warranty calculation overlooked cold-weather degradation, delaying approval.",
        "Warning the fleet director, the procurement memo noted that their warranty calculation overlooked cold-weather degradation, which stalled voting.",
        "The procurement memo warned the fleet director that the vendor's warranty calculation overlooked cold-weather degradation, an omission that delayed board approval.",
      ],
      correct: 2,
    },
    reteach:
      "When editing complex academic prose, strip each sentence down to its grammatical skeleton before checking agreement or modifier links. Cross out intervening prepositional and parenthetical phrases like 'along the riverfront corridor' or 'rather than upfront purchases' so the true subject sits right beside its verb. Next, test every opening verbal phrase by asking 'Who performed this action?' and placing that exact noun immediately after the comma. Finally, audit pronouns like 'his', 'they', and 'which' to confirm each points cleanly to one unmistakable antecedent.",
    transfer: {
      setting: "Legal clinic memorandum",
      prompt: "An intern drafts for a tenant-rights memo: 'Filing an escrow petition with the housing clerk protect residents from retaliatory fees, and neither the landlord nor the property managers was notified on time.' Which edit fixes both structural errors?",
      choices: [
        "Filing an escrow petition with the housing clerk protects residents from retaliatory fees, and neither the landlord nor the property managers were notified on time.",
        "Filing an escrow petition with the housing clerk protect residents from retaliatory fees, and neither the landlord nor the property managers were notified on time.",
        "Filing an escrow petition with the housing clerk protects residents from retaliatory fees, and neither the landlord nor the property managers has been notified on time.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which two-sentence addition to an infrastructure proposal demonstrates accurate control of a complex gerund subject, parallel structure, and unambiguous reference?",
      choices: [
        "Coordinating substation upgrades with route expansion require regional planning, transparent budgeting, and to consult riders early. That keeps schedules steady.",
        "Coordinating substation upgrades with route expansion requires regional planning, transparent budgeting, and early rider consultation. This alignment keeps construction schedules predictable.",
        "Having coordinated substation upgrades with route expansion, predictable construction schedules require regional planning, budgeting transparently, and rider consultation.",
      ],
      correct: 1,
      rubric: {
        what: "controlling complex grammatical structures, agreement across intervening elements, modifier attachment, and precise reference in formal writing",
        notYet: "Leaves subject-verb mismatches across long clauses, dangling opening modifiers, or ambiguous pronoun references unedited in formal drafts.",
        partly: "Repairs clear agreement or modifier errors in most clauses, while one subtle reference ambiguity or parallelism lapse persists.",
        yes: "Maintains accurate agreement, logical modifier placement, parallel phrasing, and unmistakable reference across complex, multi-clause sentences.",
      },
    },
  },

  "ccss.ela.l.11-12.1a": {
    materials: "editorial style-comparison cards (academic journal, newsroom AP style, literary essay), highlighter set, and discussion notes",
    stimulus:
      "High-School Publications Board — Style Debate Excerpts\nDraft A (Literary Magazine Profile): 'Every volunteer brought their own sketchbooks, hoping to boldly capture the courtyard before demolition.'\nDraft B (AP-Style News Brief): 'Each volunteer brought a sketchbook to capture the courtyard boldly before demolition.'\nReviewer Comment 1: 'Never split an infinitive or use singular \"they\"—both are always ungrammatical.'\nReviewer Comment 2: 'Grammar rules do not matter in magazines, so we should ignore conventions altogether.'",
    teach:
      "English usage is shaped by living conventions that evolve across centuries and vary across publishing communities rather than by fixed natural laws. Nineteenth-century grammarians borrowed the ban on split infinitives from Latin, where infinitives are single indivisible words, yet modern editors widely accept 'to boldly capture' when moving the adverb sounds stiff or alters emphasis. Similarly, singular 'they' has appeared in English prose since the fourteenth century and is now endorsed by major style manuals including Chicago, APA, and AP, though some traditional academic venues still prefer rephrasing to a plural subject. Skilled writers neither treat disputed preferences as absolute taboos nor abandon conventions; they align each choice with their venue's expectations and communicative purpose.",
    guided: {
      prompt: "How should the publications board evaluate Reviewer Comment 1 and Reviewer Comment 2 during their style-sheet meeting?",
      choices: [
        "Adopt Reviewer Comment 1 across all school publications because traditional rules override evolving editorial guides.",
        "Reject both extremes because split infinitives and singular 'they' are context-dependent conventions governed by audience and house style.",
        "Adopt Reviewer Comment 2 for creative genres because literary magazines operate outside shared grammatical conventions.",
      ],
      correct: 1,
      hint: "Consider whether either reviewer accurately reflects how real editorial guides handle historically contested usage.",
    },
    practice: {
      prompt: "Why might an editor keep 'to carefully verify' in an investigative feature yet still revise 'to in every instance verify' in the same article?",
      choices: [
        "Because single-word adverbs always precede verbs in modern English, whereas prepositional phrases are prohibited inside clauses.",
        "Because newsrooms forbid multi-word modifiers inside infinitives strictly to preserve classical Latin syntax.",
        "Because a concise split preserves clarity and natural rhythm, whereas a lengthy interruption strains comprehension.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each usage example to the historical or contextual principle that explains why editors treat it differently across venues.",
      pairs: [
        ["Ending a sentence with a preposition ('a policy voters pushed back against')", "Natural English idiom once discouraged by Latin-modeled rules"],
        ["Using singular 'they' for an unspecified individual ('an applicant may submit their portfolio')", "Centuries-old English practice now accepted by major modern stylebooks"],
        ["Choosing 'less than ten miles' instead of 'fewer than ten miles'", "Treats distance as a continuous quantity rather than countable items"],
        ["Writing 'impact' as a transitive verb in a business report versus an academic monograph", "Widely routine in corporate prose yet occasionally resisted by conservative literary editors"],
      ],
    },
    check: {
      prompt: "A senior drafts a scholarship reflection ending with 'the mentor I learned the most from.' A peer insists she change it to 'the mentor from whom I learned the most.' Which editorial judgment best reflects Grade 11–12 usage awareness?",
      choices: [
        "Both forms are grammatically valid; select the phrasing whose formality matches the essay's overall voice and audience.",
        "The peer's version is the only grammatically defensible choice because standard English prohibits terminal prepositions.",
        "The original version must stay unchanged because 'whom' has disappeared from contemporary formal writing.",
      ],
      correct: 0,
    },
    reteach:
      "Distinguish between structural grammar that creates confusion and contested usage conventions that vary by community and era. A misplaced modifier that makes a building appear to walk down the street genuinely breaks meaning, whereas choosing between 'data is' and 'data are' or deciding whether to keep a serial comma depends on which house style governs your document. Ask three questions whenever a usage dispute arises: Does the phrasing obscure meaning? Has usage shifted in reputable contemporary prose? What does the target venue's style guide recommend?",
    transfer: {
      setting: "Cross-publication editorial note",
      prompt: "A student adapts her capstone findings for both a university humanities journal and a local civic newsletter. In which scenario does she demonstrate informed awareness of contested usage?",
      choices: [
        "She removes every contraction and idiom from the civic newsletter because formal academic conventions apply equally to every readership.",
        "She follows the humanities journal's preference for plural 'media are' and formal relative clauses while keeping idiomatic phrasing in the newsletter.",
        "She leaves inconsistent spelling and subject-verb mismatches in both pieces because usage conventions shift continuously over time.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which rationale best justifies keeping a contested usage choice in a submission-ready editorial memo?",
      choices: [
        "The phrasing matches everyday casual speech, so formal publication guidelines should never constrain a writer's wording.",
        "Classic nineteenth-century grammar handbooks prohibit the alternative, making this wording universally mandatory in English.",
        "Current major style guides accept this form for the intended readership, and it expresses the nuance more clearly than a stiff workaround.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how English usage conventions evolve over time and vary legitimately across audiences, genres, and style guides",
        notYet: "Treats contested usage preferences as rigid universal bans or dismisses all editorial conventions as arbitrary.",
        partly: "Recognizes that usage varies by audience or era, while giving a general explanation unsupported by style-guide or clarity criteria.",
        yes: "Articulates clearly why specific usage choices are accepted in one register and contested in another, aligning edits with audience and clarity.",
      },
    },
  },

  "ccss.ela.l.11-12.1b": {
    materials: "usage reference excerpts (Merriam-Webster, Garner's Modern English Usage, Chicago Manual of Style), copy-edit log, and draft manuscript",
    stimulus:
      "Student Science-Journal Copy-Editing Desk Log\nManuscript sentence 1: 'The water-quality data from twelve estuary gauges is archived in an open repository.'\nManuscript sentence 2: 'The advisory panel is comprised of three hydrologists, two tribal water stewards, and a municipal planner.'\nManuscript sentence 3: 'Residents felt disinterested in attending a third zoning workshop after their prior comments went unanswered.'\nReference Excerpts:\n- Chicago Manual of Style (18th ed.): Scientific prose often treats 'data' as plural ('data are'); general prose widely accepts singular 'data is'.\n- Garner's Modern English Usage: 'Whole comprises parts'; avoid 'is comprised of' in formal prose; reserve 'disinterested' for 'impartial' and 'uninterested' for 'lacking interest'.\n- Merriam-Webster: 'is comprised of' and 'disinterested' meaning 'bored' occur in published usage but draw frequent criticism from careful readers.",
    teach:
      "When usage authorities disagree, resolving a question means consulting reputable references, weighing the risk of distracting skeptical readers, and documenting a consistent policy rather than guessing. On sentence 1, *Chicago* notes that scientific journals typically treat 'data' as a plural count noun ('data are'), so a science journal should adopt 'data are' consistently across the issue. On sentences 2 and 3, *Merriam-Webster* records descriptive evidence that 'is comprised of' and 'disinterested' (= bored) appear in print, while *Garner's* warns that critical editors reject both. When a clean, universally accepted substitute exists—'consists of' or 'comprises', and 'uninterested'—choosing the uncontested form preserves exact meaning without alienating strict readers.",
    guided: {
      prompt: "Using the copy-editing desk log, which revision of sentences 2 and 3 satisfies both strict prescriptive editors and general readers without changing the intended meaning?",
      choices: [
        "Change 'is comprised of' to 'comprises of' and replace 'disinterested' with 'indifferent to impartiality'.",
        "Keep 'is comprised of' because dictionaries record it, and replace 'disinterested' with 'unbiased'.",
        "Change 'is comprised of' to 'consists of' and replace 'disinterested' with 'uninterested'.",
      ],
      correct: 2,
      hint: "Look for replacements that express the exact intended meaning ('made up of' and 'lacking interest') while avoiding both disputed forms.",
    },
    practice: {
      prompt: "In the student science journal, the managing editor notices 'data is' on page 2 and 'data are' on page 7. Which editorial action best applies the reference excerpts?",
      choices: [
        "Standardize on 'data are' across the science journal and log the decision on the issue style sheet so every contributor stays consistent.",
        "Leave both forms intact because *Chicago* indicates that both singular and plural treatments exist in contemporary English.",
        "Replace every instance of 'data' with 'information' because the word 'data' cannot be used accurately in modern academic prose.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each contested usage problem to the most defensible resolution supported by modern usage manuals.",
      pairs: [
        ["'The committee comprises of five fellows.'", "Drop 'of' ('comprises five fellows') or write 'consists of five fellows'"],
        ["'An uninterested judge should hear the appeal.'", "Use 'disinterested' to mean impartial rather than bored"],
        ["'The policy will effect small clinics immediately.'", "Use 'affect' as the verb meaning 'influence' unless meaning 'bring about'"],
        ["'Hopefully, the archive will reopen in June.'", "Accept in general prose, or write 'We hope the archive will reopen' if the journal enforces strict style"],
      ],
    },
    check: {
      prompt: "A senior writing a legal-studies paper checks two dictionaries on 'flaunt' versus 'flout' after drafting: 'Several contractors flaunted the municipal noise ordinance.' Why must she revise 'flaunted'?",
      choices: [
        "Because 'flaunt' belongs strictly to informal speech and lacks standing in formal legal or statutory writing.",
        "Because 'flaunt' means 'display boastfully,' whereas 'flout' means 'openly defy a rule,' reversing the intended sense.",
        "Because 'flaunt' takes a passive verb construction whenever it appears alongside municipal ordinances or statutory nouns.",
      ],
      correct: 1,
    },
    reteach:
      "Treat usage references as evidence-gathering tools rather than magic rulebooks. First, check whether the issue is a genuine semantic confusion (like 'disinterested' vs. 'uninterested' or 'flout' vs. 'flaunt'), where the wrong word misstates your meaning. Second, if both variants carry the same meaning (like 'data is' vs. 'data are' or 'none is' vs. 'none are'), consult your discipline's preferred guide—APA, MLA, Chicago, or AP—and apply one consistent choice throughout the entire manuscript. Whenever a contested phrasing offers no rhetorical advantage over an uncontested alternative, pick the clear wording that keeps attention on your argument.",
    transfer: {
      setting: "Editorial style memo",
      prompt: "While editing a regional economics report, you encounter: 'The census bureau's criteria for rural classification is outdated, and the revision will have a direct affect on grant eligibility.' Which revision resolves both usage questions accurately?",
      choices: [
        "The census bureau's criteria for rural classification is outdated, and the revision will have a direct effect on grant eligibility.",
        "The census bureau's criterion for rural classification are outdated, and the revision will have a direct affect on grant eligibility.",
        "The census bureau's criteria for rural classification are outdated, and the revision will have a direct effect on grant eligibility.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which editing workflow best demonstrates principled resolution of a complex or contested usage question during final manuscript preparation?",
      choices: [
        "Consult authoritative usage guides, verify discipline expectations, choose the wording that protects clarity and consistency, and record the rule on the project style sheet.",
        "Run an automated grammar checker, accept every flagged suggestion automatically, and skip style-manual lookup to keep formatting uniform.",
        "Survey classmates informally, adopt whichever phrasing sounds most familiar aloud, and vary the choice across sections to avoid repetition.",
      ],
      correct: 0,
      rubric: {
        what: "consulting authoritative usage references to make consistent, meaning-preserving edits on complex or contested usage questions",
        notYet: "Guesses on contested usage without consulting references or applies inconsistent choices across sections of the same manuscript.",
        partly: "Consults a usage reference to resolve one disputed term, while leaving a semantic confusion or cross-section inconsistency unresolved.",
        yes: "Distinguishes semantic errors from stylistic disputes using authoritative guides and enforces clear, consistent choices across the piece.",
      },
    },
  },

  "ccss.ela.l.11-12.2": {
    materials: "copy-editing checklist (capitalization, punctuation, US/UK spelling), capstone abstract proof, and style-sheet template",
    stimulus:
      "Senior Capstone Abstract — Pre-Submission Proof\n(1) Between 2019 and 2024, researchers from the Chesapeake Bay Foundation partnered with county Soil Conservation Districts to monitor restored oyster reefs along the Choptank river. (2) Their analysis compared three variables; dissolved oxygen, juvenile crab density, and winter sediment accumulation. (3) As lead ecologist Dr. Miriam Osei noted, \"Reef elevation matters as much as shell volume\". (4) Preliminary totals showed favourable survival rates across four eastern Maryland tributaries, yet long-term funding remains uncertain.",
    teach:
      "Preparing a complex manuscript for submission requires checking mechanical conventions as an integrated system of capitalization, punctuation, and spelling consistency. In sentence 1, generic organizational descriptors ('county soil conservation districts') stay lowercase unless naming one official entity, whereas geographic proper names capitalize both elements ('Choptank River'). In sentence 2, a colon—not a semicolon—introduces an appositive list after an independent clause ('compared three variables:'). Sentence 3 places the period inside the closing quotation marks under standard American punctuation ('volume.\"'), and sentence 4 breaks orthographic consistency by mixing British 'favourable' into an otherwise American English manuscript.",
    guided: {
      prompt: "Which revision of sentences 1 and 2 fixes both the capitalization inconsistencies and the list-introducing punctuation error?",
      choices: [
        "Lowercase 'soil conservation districts', capitalize 'River' in 'Choptank River', and replace the semicolon after 'variables' with a colon.",
        "Capitalize 'County' before 'Soil Conservation Districts', keep 'Choptank river' lowercase, and replace the semicolon with a comma.",
        "Lowercase 'Chesapeake Bay Foundation', capitalize 'Oyster Reefs', and keep the semicolon before the three-item series.",
      ],
      correct: 0,
      hint: "Official named institutions and named rivers take capitals, generic plural institutions stay lowercase, and a colon introduces a formal list after a complete clause.",
    },
    practice: {
      prompt: "Why do sentences 3 and 4 still require copy-editing before the capstone abstract is submitted to a U.S. high-school research symposium?",
      choices: [
        "Sentence 3 needs a semicolon after 'noted', and sentence 4 over-hyphenates the modifier 'long-term' before a noun.",
        "Sentence 3 puts the period outside the closing quote, and sentence 4 mixes British 'favourable' into U.S. prose.",
        "Sentence 3 capitalizes 'Dr.' unnecessarily, and sentence 4 leaves 'eastern' lowercase even though directions take capitals.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each mechanical error in a submission draft with the exact copy-editing rule that repairs it.",
      pairs: [
        ["'We toured the senate chamber before meeting Senator Park.'", "Capitalize a title directly before a name; lowercase generic chamber references"],
        ["'The lab measured two outcomes; salinity and turbidity.'", "Use a colon after an independent clause to introduce a series"],
        ["'Her report called the watershed \"surprisingly resilient\".'", "Place periods and commas inside closing quotation marks in U.S. style"],
        ["'The program analysed local harbor data.'", "Maintain uniform American spelling ('analyzed', 'harbor') across one manuscript"],
      ],
    },
    check: {
      prompt: "Inspect this bibliography note from the same capstone packet: 'The Maryland Department of Natural resources published its spring, 2024 survey, however; the Choptank appendix remained offline.' Which edited version satisfies standard submission conventions?",
      choices: [
        "The Maryland Department of Natural Resources published its Spring 2024 survey, however, the Choptank appendix remained offline.",
        "The Maryland department of natural resources published its spring 2024 survey; however the Choptank appendix remained offline.",
        "The Maryland Department of Natural Resources published its spring 2024 survey; however, the Choptank appendix remained offline.",
      ],
      correct: 2,
    },
    reteach:
      "Never proofread for capitalization, punctuation, and spelling in a single hurried pass—your eye will glide over surface slips while following the ideas. Run three focused micro-passes instead. On pass one, scan proper nouns, institutional titles, seasons (lowercase in prose), and geographic terms. On pass two, test every semicolon, colon, dash, and quotation mark boundary: confirm semicolons join independent clauses or complex list items, colons follow complete lead-ins, and U.S. periods sit inside quotes. On pass three, verify uniform national spelling conventions and domain terms.",
    transfer: {
      setting: "History journal submission proof",
      prompt: "A student proofreads a manuscript sentence: 'During the winter of 1937, delegates from several midwestern Universities met along the Ohio river; they debated one urgent question, how could floodwalls protect downtown warehouses?' Which edit prepares the sentence cleanly for publication?",
      choices: [
        "During the winter of 1937, delegates from several midwestern universities met along the Ohio River; they debated one urgent question: how could floodwalls protect downtown warehouses?",
        "During the Winter of 1937, delegates from several Midwestern Universities met along the Ohio River: they debated one urgent question; how could floodwalls protect downtown warehouses?",
        "During the winter of 1937, delegates from several midwestern universities met along the Ohio river, they debated one urgent question: how could floodwalls protect downtown warehouses?",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which excerpt from a senior portfolio is completely ready for formal U.S. academic submission in capitalization, punctuation, and spelling?",
      choices: [
        "Professor Alvarez directs the Biology Department at northern state university; her team's colour-coded charts show \"rapid canopy recovery\".",
        "Professor Alvarez directs the biology department at Northern State University; her team's color-coded charts document \"rapid canopy recovery.\"",
        "professor Alvarez directs the Biology department at Northern State University: her team's color-coded charts document \"rapid canopy recovery.\"",
      ],
      correct: 1,
      rubric: {
        what: "applying consistent standard English capitalization, punctuation, and orthographic conventions across a complex submission draft",
        notYet: "Leaves mixed institutional capitalization, misplaced quotation punctuation, clause-joining punctuation slips, or inconsistent spelling variants unedited.",
        partly: "Applies most capitalization and punctuation rules accurately, with occasional inconsistency in title case, colon/semicolon boundaries, or spelling variants.",
        yes: "Delivers submission-ready consistency across proper-noun capitalization, formal punctuation, quotation mechanics, and uniform spelling throughout the piece.",
      },
    },
  },

  "ccss.ela.l.11-12.2a": {
    materials: "Chicago-style hyphenation decision tree, compound-modifier strip cards, and an architectural preservation brief",
    stimulus:
      "Historic Civic Library Preservation Brief — Draft Excerpt\n(1) Volunteers documented the well preserved limestone facade before scaffolding went up. (2) Inside, the newly-restored reading room retains its nineteenth and twentieth-century oak shelving. (3) The committee's small business advisory group argued that workers must recover the worn leather seats rather than replace the frames. (4) Although the roof trusses are well-engineered, the north cornice remains severely weathered.",
    teach:
      "Hyphens are precision tools that prevent readers from misgrouping words in dense prose. Four core principles resolve almost every hyphenation question. First, hyphenate compound modifiers that come before a noun ('well-preserved limestone facade', 'small-business advisory group'), but leave them open when they follow a linking verb in the predicate ('roof trusses are well engineered'). Second, never hyphenate adverbs ending in '-ly' plus a participle ('newly restored reading room'), because '-ly' already signals adverbial modification. Third, use a suspended hyphen when two compounds share a base word ('nineteenth- and twentieth-century oak shelving'). Fourth, insert a hyphen to prevent misreading pairs like 're-cover' (put a new cover on) versus 'recover' (regain).",
    guided: {
      prompt: "In sentences 1 and 2 of the preservation brief, which pair of edits follows standard hyphenation conventions accurately?",
      choices: [
        "Leave 'well preserved' open and keep the hyphen in 'newly-restored' while leaving 'nineteenth' unhyphenated.",
        "Hyphenate 'well-preserved', remove the hyphen from 'newly restored', and add a suspended hyphen to 'nineteenth- and twentieth-century'.",
        "Hyphenate 'well-preserved' and 'newly-restored', and remove the hyphen from 'twentieth-century' so both centuries match.",
      ],
      correct: 1,
      hint: "Check modifier position before a noun, the '-ly' adverb exception, and how two centuries share the word 'century'.",
    },
    practice: {
      prompt: "Why do sentences 3 and 4 of the preservation brief require editing to prevent ambiguity and predicate over-hyphenation?",
      choices: [
        "Sentence 3 should hyphenate 'worn-leather' before 'seats', and sentence 4 should hyphenate 'severely-weathered' for emphasis.",
        "Sentence 3 should close 'smallbusiness' into one word, and sentence 4 should keep 'well-engineered' hyphenated after 'are'.",
        "Sentence 3 needs 'small-business' and 're-cover' for clarity, while sentence 4 should open 'well engineered' after 'are'.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each compound expression to the hyphenation rule that determines whether a hyphen belongs there.",
      pairs: [
        ["'a decision-making rubric' vs. 'a rubric for decision making'", "Hyphenate compound modifier before a noun; leave open after"],
        ["'a widely cited monograph'", "Do not hyphenate an '-ly' adverb paired with a participle"],
        ["'pre- and post-industrial neighborhoods'", "Use a suspended hyphen when parallel prefixes share one base"],
        ["'mid-Victorian ironwork'", "Hyphenate a prefix attached to a capitalized proper root"],
      ],
    },
    check: {
      prompt: "An urban-planning student writes: 'The city's long term transit plan relies on high-capacity rail corridors that are federally-funded.' Which revised sentence observes every hyphenation convention?",
      choices: [
        "The city's long-term transit plan relies on high-capacity rail corridors that are federally funded.",
        "The city's long-term transit plan relies on high capacity rail corridors that are federally-funded.",
        "The city's long term transit plan relies on high-capacity rail corridors that are federally funded.",
      ],
      correct: 0,
    },
    reteach:
      "When you suspect a phrase might need a hyphen, run a quick grouping test. Ask: Do these two words fuse into one single descriptive unit placed right in front of a noun? If yes—and the first word is not an '-ly' adverb—join them with a hyphen ('high-density housing', 'evidence-based rubric'). If the phrase sits after the verb ('the rubric is evidence based'), drop the hyphen unless the dictionary permanently closes or hyphenates the compound (like 'self-reliant'). Finally, check prefixes before capitals or numbers ('post-1965', 'anti-Federalist') and look for meaning traps like 're-sign' versus 'resign'.",
    transfer: {
      setting: "Biomedical research abstract",
      prompt: "A senior edits a lab summary: 'The team compared low and high-dose trials using a newly-calibrated spectrometer whose output remained tightly controlled.' Which edit repairs all hyphenation issues?",
      choices: [
        "The team compared low- and high-dose trials using a newly-calibrated spectrometer whose output remained tightly-controlled.",
        "The team compared low- and high-dose trials using a newly calibrated spectrometer whose output remained tightly controlled.",
        "The team compared low and high dose trials using a newly calibrated spectrometer whose output remained tightly-controlled.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which sentence demonstrates complete command of compound modifiers, '-ly' adverbs, suspended hyphens, and prefix conventions?",
      choices: [
        "The poorly-lit gallery displayed eighteenth and nineteenth century etchings alongside a state of the art audio guide.",
        "The poorly lit gallery displayed eighteenth- and nineteenth-century etchings alongside an audio guide that is state-of-the-art and richly-annotated.",
        "The poorly lit gallery displayed eighteenth- and nineteenth-century etchings alongside a state-of-the-art, mid-Atlantic archival map.",
      ],
      correct: 2,
      rubric: {
        what: "observing standard hyphenation conventions for compound modifiers, '-ly' adverbs, suspended compounds, prefixes, and ambiguity prevention",
        notYet: "Omits hyphens in multi-word pre-noun modifiers or adds hyphens mechanically to '-ly' adverbs and predicate phrases.",
        partly: "Applies pre-noun compound hyphenation reliably while overlooking suspended hyphens, '-ly' exceptions, or ambiguity pairs like 're-cover'.",
        yes: "Uses hyphens accurately across pre-noun and predicate compounds, '-ly' adverbs, suspended series, prefixes before capitals, and clarity pairs.",
      },
    },
  },

  "ccss.ela.l.11-12.2b": {
    materials: "Greek/Latin/French root-morphology card, discipline glossary, and a seminar paper proof",
    stimulus:
      "Seminar Draft — Print Culture and Public Health in Eighteenth-Century Europe\n(1) Pamphlet networks helped the urban bourgeoise debate quarantine policy outside royal academies. (2) Several physicians wrote under a psudonym to avoid censorship from the municipal bureaucracy. (3) Although early variolation provoked fierce skepticism, clinical logs documented a measurable phenomenom: vaccinated districts suffered lower winter mortality. (4) Achieving medical concensus required decades of cross-border liason work and rigorous statistical verification.",
    teach:
      "In upper-high-school and college writing, spelling errors rarely involve everyday sight words—they cluster around borrowed French terms, Greek-root scientific nouns, and Latinate suffix patterns that spell-checkers can miss or miscorrect. Look at the four errors in the seminar draft: 'bourgeoisie' preserves the French '-geoisie' cluster (distinct from adjective 'bourgeois'); 'pseudonym' pairs the silent-p Greek root 'pseudo-' (false) with '-onym' (name); 'phenomenon' ends in '-on' in the singular (plural 'phenomena'), never '-om'; and 'consensus' derives from Latin 'consentire' (to feel together, hence 's', not 'c' like 'census'), while 'liaison' keeps the silent internal 'i' from French 'lier' (to bind). Checking root morphology and keeping a project glossary prevents specialist terms from drifting across a long paper.",
    guided: {
      prompt: "Which set of corrections fixes all five specialist spelling errors across sentences 1 through 4 of the seminar draft?",
      choices: [
        "bourgeoise, pseudonym, phenominon, consensus, liason",
        "bourgeoisie, psudonym, phenomenon, concensus, liaison",
        "bourgeoisie, pseudonym, phenomenon, consensus, liaison",
      ],
      correct: 2,
      hint: "Verify the French endings on 'bourgeoisie' and 'liaison', the Greek 'pseudo-' prefix, singular '-on' on 'phenomenon', and the 's' in 'consensus'.",
    },
    practice: {
      prompt: "Why do many writers misspell 'consensus' as 'concensus' and 'accommodate' as 'acommodate', and what morphological check prevents both errors?",
      choices: [
        "'Consensus' shares the root 'sens-' (consent/sense) rather than 'census', and 'accommodate' combines 'ac-' + 'com-' + 'mod-', doubling both 'c' and 'm'.",
        "'Consensus' drops its 'c' before every front vowel, and 'accommodate' doubles consonants only when used in British academic prose.",
        "'Consensus' is an irregular French borrowing with no Latin root, and 'accommodate' doubles whichever syllable receives primary stress.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each frequently misspelled academic or borrowed term to the etymological or morphological clue that locks in its spelling.",
      pairs: [
        ["'pseudonym'", "Greek 'pseudo-' (false, silent p) + '-onym' (name)"],
        ["'bureaucracy'", "French 'bureau' (desk/office) + Greek '-cracy' (rule)"],
        ["'surveillance'", "French 'sur-' (over) + 'veiller' (watch), keeping '-veill-'"],
        ["'supersede'", "Only English verb ending in '-sede' (Latin 'sedere', to sit above)"],
      ],
    },
    check: {
      prompt: "During proofreading, a spell-checker passes this sentence without flags: 'The archivists confirmed that the two manuscripts were complimentary editions containing discrete marginalia.' Which judgment identifies the hidden spelling error?",
      choices: [
        "'Discrete' should be revised to 'discreet' because the marginalia are separate individual annotations in the folio.",
        "'Complimentary' should be 'complementary' because the two editions complete each other rather than offer praise.",
        "'Archivists' should be spelled 'archavists' so the interior vowel aligns with the related historical root 'archaic'.",
      ],
      correct: 1,
    },
    reteach:
      "Automated spell-checkers catch transposed letters in common words, yet they routinely overlook two high-school hazards: wrong homophone pairs ('complementary/complimentary', 'principal/principle', 'discrete/discreet') and unfamiliar discipline-specific borrowings that slip past quick reading. Build a mini project glossary at the top of your drafting document listing every specialist term, proper name, and foreign loanword you use more than once. Pair tricky spellings with a brief root anchor—such as 'con-SENS-us' (shared sense) or 'in-OCUL-ate' (Latin 'oculus', eye/bud)—and search-verify each term across the entire paper before submission.",
    transfer: {
      setting: "AP European History research essay",
      prompt: "A student proofreads a thesis paragraph: 'Enlightenment salons functioned as a crucial liason between aristocratic patrons and print entrepreneurs, gradually eroding old-regime heirarchies while fostering miscellanious scientific journals.' Which line corrects every specialist spelling error?",
      choices: [
        "liaison, heirarchies, miscellaneous",
        "liason, hierarchies, miscellaneous",
        "liaison, hierarchies, miscellaneous",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which academic sentence spells every specialist term, Greek/Latin derivative, and homophone accurately?",
      choices: [
        "The committee reached a unanimous consensus to accommodate both complementary datasets, noting that the statistical phenomenon superseded earlier surveillance models.",
        "The committee reached a unanimous concensus to acommodate both complimentary datasets, noting that the statistical phenomenon superceded earlier surveilance models.",
        "The committee reached a unanimous consensus to accommodate both complimentary datasets, noting that the statistical phenomena superseded earlier surveillance models.",
      ],
      correct: 0,
      rubric: {
        what: "verifying and maintaining accurate spelling of technical, borrowed, and homophonous academic vocabulary throughout an extended text",
        notYet: "Relies solely on basic spell-check, leaving borrowed words, scientific roots, or look-alike homophones misspelled across a draft.",
        partly: "Spells most discipline vocabulary accurately while missing one subtle homophone distinction or inconsistent loanword spelling.",
        yes: "Maintains accurate, consistent spelling across specialist terminology, etymological roots, and academic homophones from introduction to bibliography.",
      },
    },
  },

  "ccss.ela.l.11-12.3a.reception": {
    materials: "clause-mapping transparency sheet, periodic-sentence diagram, and a nineteenth-century civic prose excerpt",
    stimulus:
      "Synthetic Nineteenth-Century Civic Essay Excerpt — On Public Deliberation\n\"Though the clamor of faction may for a season drown out the quieter testimonies of experience, and though impatient magistrates—tempted by the apparent efficiency of decree—may grow weary of the slow friction of open debate, it is precisely in that contested interval, where assumptions must answer to contradiction, that a self-governing community tests whether its laws deserve endurance.\"",
    teach:
      "Demanding historical, legal, and literary texts often pack an entire argument into a single periodic sentence that delays its main clause until the end. To unpack the civic essay excerpt, map its syntactic hierarchy rather than reading linearly from word to word. Two parallel concessive clauses introduced by 'Though ... and though ...' establish obstacles (factional clamor and impatient magistrates), with an em-dash participial interruption explaining the magistrates' temptation. Only after that buildup does the main cleft clause arrive—'it is precisely in that contested interval ... that a self-governing community tests whether its laws deserve endurance'—using the structural delay to make 'contested interval' feel earned and indispensable.",
    guided: {
      prompt: "In the civic essay excerpt, what is the syntactic function of the two opening 'Though' clauses relative to the final main clause?",
      choices: [
        "They concede real threats to public debate so that the delayed main clause lands with heightened rhetorical weight.",
        "They provide chronological evidence proving that magistrates eliminated open debate during an earlier historical era.",
        "They serve as independent counterarguments that overturn the writer's claim about self-governing communities.",
      ],
      correct: 0,
      hint: "Notice how 'Though ... and though ...' acknowledges obstacles before pivoting to the writer's core assertion at 'it is precisely'.",
    },
    practice: {
      prompt: "Inside the excerpt, what specific role does the em-dash phrase '—tempted by the apparent efficiency of decree—' perform?",
      choices: [
        "It shifts the sentence's grammatical subject away from 'impatient magistrates' onto the abstract noun 'efficiency'.",
        "It pauses the second concessive clause to clarify magistrates' motive without breaking clause syntax.",
        "It signals that the author privately prefers rule by decree as faster and steadier than protracted public debate.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each syntactic choice in demanding prose to the reading or emphasis effect it produces.",
      pairs: [
        ["Periodic sentence delaying the main verb until the close", "Builds suspense and concentrates weight on the final claim"],
        ["Parallel anaphora ('Though the clamor ... and though impatient magistrates ...')", "Links separate obstacles as equal parts of one tension"],
        ["It-cleft structure ('it is precisely in that contested interval ... that')", "Spotlights one phrase as the decisive locus of meaning"],
        ["Parenthetical em-dash modifier ('—tempted by the apparent efficiency of decree—')", "Inserts a psychological motive while suspending the main clause"],
      ],
    },
    check: {
      prompt: "Read this dense sentence from a constitutional commentary: 'Not by extinguishing dissent, which would hollow out the very consent that legitimizes authority, but by channeling disagreement into public record do courts sustain civic trust.' What is the core subject-verb assertion once the inverted opening is unpacked?",
      choices: [
        "Dissent hollows out public records whenever appellate courts attempt to extinguish popular authority directly.",
        "Public records legitimize constitutional authority by removing noisy disagreement from formal judicial proceedings.",
        "Courts sustain civic trust by channeling disagreement into public record rather than suppressing dissent.",
      ],
      correct: 2,
    },
    reteach:
      "When a 60-word sentence from a founding document or philosophical essay feels impenetrable, dissect it in three deliberate moves. First, bracket every parenthetical aside set off by dashes, commas, or parentheses and read around them temporarily so you can hear the backbone. Second, locate the main subject and main verb—watch for inverted order ('do courts sustain') or delayed 'it is ... that' clefts after long 'although/when/if' openers. Third, put the subordinate clauses back in and ask why the author ordered them that way: concessions build credibility, appositives sharpen definitions, and periodic delays save the punchline for last.",
    transfer: {
      setting: "Supreme Court opinion analysis",
      prompt: "A student reads an appellate excerpt: 'However compelling the municipality's administrative convenience may appear in isolation, no regulation that conditions access to a public forum upon the viewpoint of the speaker can survive constitutional scrutiny.' Which plain-language paraphrase preserves the exact syntactic logic?",
      choices: [
        "Even when a city's logistical concern looks strong alone, any rule tying public-forum access to speaker viewpoint fails review.",
        "Because a city's administrative convenience appears compelling in isolation, courts permit viewpoint restrictions whenever public space is crowded.",
        "Constitutional scrutiny applies strictly when a litigant challenges municipal administrative convenience rather than forum viewpoint rules.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which analytical sentence best explains how sentence architecture shapes meaning in the nineteenth-century civic essay excerpt?",
      choices: [
        "The author builds one extended sentence primarily to display elevated diction, since reordering the clauses would leave the claim's rhetorical emphasis unchanged.",
        "Stacking two 'though' concessions before an 'it is precisely ... that' cleft centers contradiction as the crucible of durable law.",
        "Opening with 'though' and enclosing 'decree' in em-dashes implies that magistrates' impatience outweighs the value of open deliberation.",
      ],
      correct: 1,
      rubric: {
        what: "tracing complex syntax—periodic clauses, concessions, inversions, and embedded modifiers—to comprehend demanding prose and explain rhetorical emphasis",
        notYet: "Summarizes isolated phrases from a complex sentence while misidentifying the main subject-verb assertion or reversing concessive logic.",
        partly: "Extracts the basic core claim of a dense sentence while offering only a general comment on how clause order or modifiers shape emphasis.",
        yes: "Maps clause hierarchy accurately to recover exact meaning and explains how periodic structure, parallelism, or subordination creates emphasis.",
      },
    },
  },

  // =========================================================================
  // OPINION / ARGUMENT WRITING (6 skills)
  // =========================================================================

  "ccss.ela.w.11-12.1": {
    materials: "argument-architecture matrix (claim, qualification, warrant, counterclaim), groundwater policy brief, and evidence audit sheet",
    stimulus:
      "Senior Seminar Argument Draft — Managing Regional Aquifer Depletion\nDraft Thesis A: 'Agricultural groundwater pumping is destroying western valleys and should be banned immediately across every farm.'\nDraft Thesis B: 'Because uniform pumping bans would bankrupt small orchards while voluntary pledges have not slowed aquifer decline, regional water boards should pair tiered extraction metering with public rebates for drip-irrigation retrofits.'\nAvailable Evidence:\n- 15-year USGS well-depth readings showing a 28-foot water-table drop in three unregulated counties\n- Comparative study of two neighboring basins where tiered metering cut extraction 19% within four years without reducing net crop yield\n- County extension survey noting that retrofit costs exceed annual cash reserves for 62% of farms under 80 acres",
    teach:
      "An extended Grade 11–12 argument moves well beyond a binary 'pro or con' claim to build a nuanced, defensible thesis anchored in valid reasoning and sufficient evidence. Draft Thesis A falls into absolutist overstatement ('banned immediately across every farm') that ignores economic realities in the evidence set. Draft Thesis B distinguishes its position from two flawed alternatives—uniform bans and ineffective voluntary pledges—then proposes a calibrated two-part policy backed directly by all three datasets: USGS well-depth trends establish urgency, the comparative basin study supplies causal evidence for tiered metering, and the extension survey justifies pairing metering with retrofit rebates for smaller farms.",
    guided: {
      prompt: "Why does Draft Thesis B establish a far stronger foundation for an extended argument than Draft Thesis A?",
      choices: [
        "It avoids taking a clear policy stance so readers from competing agricultural and urban interest groups will agree automatically.",
        "It qualifies its stance against rival options and aligns its two-part policy with both water and farm-cost data.",
        "It relies on vivid urgency while deferring specific policy mechanisms and financing proposals until the essay's closing section.",
      ],
      correct: 1,
      hint: "Look at how Draft Thesis B accounts for both the aquifer decline and the financial constraint on smaller farms shown in the data.",
    },
    practice: {
      prompt: "Suppose a student cites only one dry summer's rainfall record to prove that voluntary conservation cannot protect the aquifer. Which logical flaw weakens that reasoning?",
      choices: [
        "Circular reasoning, because annual rainfall totals merely restate the formal hydrological definition of an underground aquifer.",
        "False authority, because regional meteorological stations lack accreditation to publish groundwater withdrawal readings.",
        "Insufficient evidence, because one seasonal anomaly cannot establish a multi-year extraction trend.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of evidence from the aquifer file to the exact argumentative function it performs in Draft Thesis B.",
      pairs: [
        ["15-year USGS well-depth drop of 28 feet", "Establishes sustained severity of the unregulated baseline"],
        ["Neighboring basin 19% cut with steady crop yield", "Demonstrates feasibility and effectiveness of tiered metering"],
        ["62% of small farms lacking cash for upfront retrofits", "Justifies pairing regulation with targeted public rebates"],
        ["Failure of prior voluntary conservation pledges", "Distinguishes the claim from an inadequate status-quo alternative"],
      ],
    },
    check: {
      prompt: "Which body-paragraph claim best connects the comparative basin study to Draft Thesis B through an explicit logical warrant?",
      choices: [
        "Because comparable basins cut pumping 19% under tiered pricing while sustaining yields, metering can slow drawdown without hurting farms.",
        "A neighboring basin reduced extraction by 19% after metering began, proving beyond dispute that every agricultural region nationwide should adopt identical fee schedules.",
        "Since one basin lowered pumping after metering began, voluntary pledges are indefensible and targeted irrigation rebates are no longer fiscally warranted.",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating or drafting an extended argument, test your thesis and evidence with the 'Claim–Scope–Warrant' check. First, check scope: does your thesis name the conditions under which your proposal works, rather than claiming 'always', 'never', or 'ban everything'? Second, test contrast: have you clearly distinguished your nuanced position from at least one plausible rival stance? Third, verify warrants: never drop a statistic and assume it speaks for itself—explicitly state why a specific dataset makes your claim more credible than competing explanations.",
    transfer: {
      setting: "Urban housing policy debate",
      prompt: "A writer arguing about short-term vacation rentals wants a nuanced thesis supported by municipal vacancy data, hotel-tax revenues, and homeowner mortgage surveys. Which thesis meets college-preparatory argumentative rigor?",
      choices: [
        "Short-term vacation rentals erode neighborhood stability everywhere and should therefore be prohibited immediately across every residential zoning district without exception.",
        "Rather than banning owner-occupied duplexes, cities should cap investor-owned whole-unit rentals where long-term vacancy dips below five percent.",
        "Short-term rentals bring clear tourism revenues for local restaurants alongside documented housing pressures for tenants, making this an important debate worth examining carefully.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which paragraph plan demonstrates sustained, valid reasoning for an extended argument on municipal wildfire resilience?",
      choices: [
        "Open with vivid wildfire photography, list three national disaster loss estimates, dismiss insurer solvency critiques in one line, and urge voters to approve broader municipal taxes.",
        "Summarize two opposing city council floor speeches neutrally, compile ten years of county rainfall averages without interpretation, and close by affirming that both positions raise fair concerns.",
        "Pair defensible-space inspections with grants for low-income owners, contrast unfunded mandates, cite multi-year parcel loss data, and weigh enforcement costs.",
      ],
      correct: 2,
      rubric: {
        what: "constructing an extended argument with a nuanced claim, clear distinction from rival positions, valid warrants, and relevant, sufficient evidence",
        notYet: "Advances a sweeping, unqualified claim backed by thin anecdotes or single-point statistics without explicit warrants or rival perspectives.",
        partly: "States a focused claim and cites relevant data, while leaving key warrants implicit or treating opposing positions too briefly.",
        yes: "Develops a nuanced, qualified claim distinguished cleanly from counterclaims and sustained by valid warrants and sufficient, varied evidence.",
      },
    },
  },

  "ccss.ela.w.11-12.1a": {
    materials: "stakes-and-sequence outline template, policy opening drafts, and argument mapping arrows",
    stimulus:
      "Policy Essay Opening Drafts — Auditing Automated Hiring Software\nOpening 1: 'Artificial intelligence is everywhere today. Many companies use software to read resumes. Some people think this saves time, while others worry about bias. In this essay I will discuss why hiring algorithms need rules.'\nOpening 2: 'When a single resume-screening model filters forty thousand entry-level applications across a regional hospital system, a hidden proxy variable—such as penalizing employment gaps or zip codes—can quietly lock qualified candidates out of an entire labor market without a single human reviewer noticing. While industry groups argue that voluntary ethics pledges protect innovation and critics call for banning automated screening outright, neither extreme addresses accountability. State labor agencies should instead require independent pre-deployment bias audits and applicant transparency notices before high-volume screening tools go live.'",
    teach:
      "Opening an advanced argument demands more than announcing a topic; it requires framing a precise, knowledgeable claim, proving why the disagreement carries real stakes, distinguishing your position from competing camps, and previewing a logical progression. Opening 1 wastes space on generic platitudes ('everywhere today', 'some people think') and never clarifies what is at stake or how its stance differs from rival solutions. Opening 2 establishes immediate scale and human consequence (forty thousand applications filtered silently by proxy variables), maps the exact two-sided field (voluntary pledges vs. outright bans), and situates a precise institutional claim between them—signaling the exact sequence the essay will follow: hidden mechanism, limits of rival proposals, audit design, and implementation feasibility.",
    guided: {
      prompt: "Which structural achievement makes Opening 2 far more effective than Opening 1 at launching an extended Grade 11–12 argument?",
      choices: [
        "It uses dense software-engineering terminology so readers recognize the writer has mastered technical jargon early on.",
        "It delays mentioning any rival policy positions until the body so the opening thesis feels authoritative and undisputed.",
        "It proves institutional stakes, separates its claim from two rival extremes, and names a concrete audit mechanism.",
      ],
      correct: 2,
      hint: "Compare how each opening treats the stakes of the problem, competing camps, and the exact specificity of the claim.",
    },
    practice: {
      prompt: "Following Opening 2, which section sequence most logically develops the claims, counterclaims, reasons, and evidence?",
      choices: [
        "1) Show how proxy variables skew screening; 2) Test why pledges and bans fall short; 3) Detail audit and notice rules; 4) Answer small-employer cost objections.",
        "1) Trace the industrial history of paper resumes and filing cabinets; 2) Rebut employer cost objections first; 3) Mention proxy variables briefly; 4) Unveil the audit plan in the conclusion.",
        "1) Compile five textbook definitions of machine learning; 2) Quote three critics favoring full bans without rebuttal; 3) Repeat the thesis verbatim; 4) Add unrelated rules on consumer data privacy.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each opening move from Opening 2 to its argumentative job in framing a disputed issue.",
      pairs: [
        ["'filters forty thousand entry-level applications ... without a single human reviewer noticing'", "Establishes concrete scale and significance of the problem"],
        ["'While industry groups argue that voluntary ethics pledges ... and critics call for banning'", "Distinguishes the claim from two existing opposing camps"],
        ["'require independent pre-deployment bias audits and applicant transparency notices'", "States a precise, knowledgeable policy claim"],
        ["'neither extreme addresses accountability'", "Defines the exact evaluative criterion organizing the dispute"],
      ],
    },
    check: {
      prompt: "A writer drafts this introduction on high-school dual-enrollment funding: 'Dual enrollment has grown rapidly in our state over the past decade. It lets teenagers earn college credits early. However, some rural districts struggle to participate, so leaders should examine the issue carefully.' What key element is still missing?",
      choices: [
        "A formal dictionary definition of the term 'credit hour' paired with an alphabetical list of regional community colleges.",
        "A contestable claim establishing why rural gaps matter and distinguishing the writer's remedy from rival funding models.",
        "A nostalgic personal anecdote about completing a first college midterm exam before introducing any state enrollment numbers.",
      ],
      correct: 1,
    },
    reteach:
      "When your introduction sounds like a neutral textbook overview, apply the 'Stakes–Tension–Position–Path' blueprint. Start with a concrete condition showing why getting this question right matters now (Stakes). Next, name the live disagreement among informed people so readers see why reasonable minds clash (Tension). Then plant your own precise, debatable claim that clearly separates itself from at least one alternate stance (Position). Finally, sequence your body sections so each claim prepares the ground for the next—defining the problem before evaluating remedies, and answering major counterclaims where they naturally arise.",
    transfer: {
      setting: "Bioethics seminar paper",
      prompt: "You are opening an argument on whether municipal wastewater genomics should be published in real-time neighborhood dashboards. Which opening establishes stakes, distinguishes the claim from opposing views, and sets up a logical sequence?",
      choices: [
        "Wastewater testing gained public attention in recent years because laboratories can detect emerging viral fragments inside municipal sewer lines. Many civic advocates champion open dashboards while privacy researchers urge caution, so this paper explores both perspectives thoroughly.",
        "Real-time wastewater pathogen dashboards should launch on every residential block immediately because public health data is inherently beneficial to communities and privacy concerns over neighborhood mapping are routinely exaggerated by critics.",
        "Block-level wastewater maps aid clinic staffing yet risk stigmatizing districts; instead of full secrecy or raw maps, agencies should publish zip-code trends with plain risk thresholds.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which diagnostic revision turns a vague opening into a high-stakes, well-sequenced Grade 11–12 argumentative introduction?",
      choices: [
        "Replace generic setup with concrete status-quo stakes, map rival stances, state a qualified thesis, and align section order.",
        "Open with two dramatic rhetorical questions, keep the thesis broad enough to absorb every subtopic, and defer opposing perspectives to a separate closing appendix.",
        "Lead with a well-known historical quotation, avoid naming rival policy camps to preserve a cooperative tone, and preview three loosely connected themes.",
      ],
      correct: 0,
      rubric: {
        what: "introducing precise, knowledgeable claims that establish significance, distinguish opposing positions, and sequence reasons and counterclaims logically",
        notYet: "Opens with broad background platitudes, leaves stakes implicit, or announces a topic without distinguishing a precise claim from opposing views.",
        partly: "States a clear thesis and hints at stakes, while leaving rival positions vague or ordering body sections without clear logical progression.",
        yes: "Frames concrete stakes immediately, situates a precise claim against named opposing stances, and sequences claims, reasons, and counterclaims coherently.",
      },
    },
  },

  "ccss.ela.w.11-12.1b": {
    materials: "audience-values profile sheet, steel-manning revision cards, and a county school-board proposal draft",
    stimulus:
      "Draft Proposal to the County School Board — Shifting High-School Start Times from 7:25 a.m. to 8:30 a.m.\nAudience Profile: Seven elected board members accountable to taxpayers, bus-depot logistics supervisors, working families who rely on older siblings for elementary pick-up, and athletic directors managing shared fields.\nDraft Paragraph (Version 1): 'Opponents of an 8:30 a.m. start just do not care about adolescent sleep science. Everyone knows teenagers need rest, so complaining about bus schedules or sports practice is merely an excuse to avoid change.'\nAvailable Counter-Evidence & Operational Data:\n- District fleet audit: Reversing elementary and high-school bus tiers adds zero new buses and $140,000 in annual routing software/staggering costs (0.14% of operating budget).\n- Parent survey: 29% of Title I families depend on high-schoolers to meet younger siblings at 3:15 p.m.\n- Neighboring district report: Shifting high-school start times raised first-period attendance by 11% after pairing the change with free elementary after-care hubs.",
    teach:
      "Anticipating an audience's strongest objection is not a ritual concession—it is the core test of intellectual honesty and persuasive credibility. Version 1 commits the straw-man fallacy by impugning opponents' motives ('do not care about sleep science'), which immediately alienates school-board members who must answer to working families and budget auditors. Developing a counterclaim fairly means steel-manning the strongest version of the objection—recognizing that nearly a third of Title I families rely on older siblings for 3:15 p.m. childcare and that fleet costs are real—and then answering that exact concern with evidence aligned to the board's values: a tier-flip audit showing minimal bus cost and a neighboring district's free elementary after-care hub model.",
    guided: {
      prompt: "Which revision of Version 1 best represents the board's strongest objection fairly while strengthening the proposal with audience-relevant evidence?",
      choices: [
        "Critics fairly cite 3:15 p.m. sibling care for 29% of Title I families and bus costs; yet flipping tiers adds just 0.14% to budgets, freeing funds for free elementary after-care hubs.",
        "Although several vocal critics still cling to outdated bus tiers and afternoon athletic routines, decades of clinical sleep research prove adolescent biology outweighs minor district logistics.",
        "Because 29% of Title I households rely on sibling pick-up and staggered routing software requires $140,000 annually, the board should freeze start times until state transportation grants double.",
      ],
      correct: 0,
      hint: "Choose the version that states the real childcare and budget objections accurately and answers both using the district's own data.",
    },
    practice: {
      prompt: "Why does acknowledging the 29% Title I sibling-care finding make the proposal MORE persuasive to elected board members rather than weaker?",
      choices: [
        "It shifts the committee's focus away from sleep science so board members never have to evaluate unfamiliar pediatric research.",
        "It shows the writer shares the board's equity duties and built a concrete after-care fix rather than ignoring costs.",
        "It proves that resident opposition stems primarily from partisan habit rather than documented working-family constraints.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each audience-anticipation strategy to the persuasive weakness it corrects in a high-school argument draft.",
      pairs: [
        ["Steel-manning the 3:15 p.m. childcare constraint using survey data", "Replaces straw-manning opponents as uncaring"],
        ["Citing the 0.14% operating-budget fleet audit", "Addresses fiscal stewards' budget anxiety with verifiable numbers"],
        ["Explaining circadian phase delay without medical jargon", "Calibrates technical depth to lay decision-makers' knowledge"],
        ["Conceding field-lighting scheduling adjustments while citing attendance gains", "Weighs competing values honestly instead of pretending zero trade-offs exist"],
      ],
    },
    check: {
      prompt: "Suppose you are adapting the start-time argument for a town hall of varsity coaches and parents concerned about winter dusk on unlit fields. Which evidentiary adjustment best reflects that specific audience's values and concerns?",
      choices: [
        "Strip out athletic logistics entirely and lead with national SAT score trends to establish that classroom metrics outrank varsity sports.",
        "Treat afternoon field daylight as secondary to academic rigor and cite European high-school calendars where varsity sports operate off campus.",
        "Cite peer districts where morning strength sessions and shared LED municipal turf preserved practice hours while cutting athlete injury rates.",
      ],
      correct: 2,
    },
    reteach:
      "Before revising a counterclaim paragraph, run the 'Ideological Turing Test': ask whether an informed skeptic reading your summary of their objection would say, 'Yes—that accurately captures my biggest concern.' If your draft uses dismissive labels ('merely an excuse', 'fail to understand', 'simply biased'), delete them immediately. List your target audience's top two practical constraints or core values—budget limits, equity impacts, safety, fairness, or institutional precedent—and select the exact evidence that either answers those constraints directly or modifies your proposal to accommodate them.",
    transfer: {
      setting: "City planning commission hearing",
      prompt: "You are writing to small-business owners on Main Street who worry that converting twelve curb parking spaces into a protected bike lane will reduce weekday foot traffic. Which counterclaim-and-rebuttal move anticipates their values most credibly?",
      choices: [
        "Concede short-term delivery disruption during construction, then cite sales-tax gains on three comparable streets that added side-street 15-minute loading zones.",
        "Remind storefront merchants that municipal carbon-reduction pledges outweigh retail margins and urge suburban drivers to switch to commuter bicycles downtown.",
        "Emphasize that urban cyclists tend to be younger and healthier than motorists, demonstrating that merchants opposing bike lanes misread future demographic trends.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which passage demonstrates fair, thorough development of both a claim and its strongest audience-grounded counterclaim?",
      choices: [
        "Several taxpayer groups complain about municipal library Sunday hours mainly because they resent public institutions, yet libraries remain cherished civic hubs deserving full funding.",
        "Critics fairly flag Sunday overtime costs under tight budgets; however, shifting four slow weekday morning hours to Sunday keeps payroll neutral while doubling working-family access.",
        "Although Sunday openings do create modest overtime expenses for municipal payrolls, public libraries are pillars of civic literacy whose value far outweighs routine budget concerns.",
      ],
      correct: 1,
      rubric: {
        what: "developing claims and counterclaims fairly with evidence tailored to the intended audience's knowledge, concerns, values, and possible biases",
        notYet: "Omits serious objections or reduces rival views to caricatures while relying on evidence detached from the audience's priorities.",
        partly: "Mentions a realistic objection respectfully, while answering it with broad assertions rather than evidence calibrated to audience values.",
        yes: "Articulates the strongest audience-grounded objection fairly and answers or accommodates it thoroughly with directly relevant evidence.",
      },
    },
  },

  "ccss.ela.w.11-12.1c": {
    materials: "cohesion-and-syntax revision guide, multi-section argument excerpt, and logical-connector sorting deck",
    stimulus:
      "Multi-Section Argument Draft — Congestion Pricing in Mid-Sized Corridors\nSection 2 Closing: 'Peak-hour tolling reduced downtown bus delays by 24% in three pilot corridors, cutting average commute variability for shift workers.'\nSection 3 Opening (Version A): 'Furthermore, some critics say congestion tolls hurt lower-income drivers. Also, rebates can help. In addition, transit frequency must rise before tolls start.'\nSection 3 Opening (Version B): 'Even where peak-hour tolling delivers measurable reliability gains for bus riders, its legitimacy collapses if it functions as a flat surcharge on outer-ring commuters who lack rail alternatives. Addressing that regressive risk requires sequencing two safeguards before the first gantry activates: dedicating toll revenue to 10-minute bus headways along underserved arteries and issuing automatic income-tiered commuter credits.'",
    teach:
      "In an extended argument, cohesion is not built by sprinkling additive filler words like 'Furthermore', 'Also', and 'In addition' at the start of every sentence. Version A flattens crucial logical distinctions—treating a major equity counterclaim, a partial remedy, and a prerequisite condition as identical items on a grocery list. Version B coordinates the argument across major sections using syntactic architecture: an opening concessive clause ('Even where peak-hour tolling delivers measurable reliability gains') bridges directly from Section 2's evidence, a conditional main clause ('its legitimacy collapses if ...') states the exact vulnerability, and a colon-anchored parallel infinitive/participial pair ('dedicating ... and issuing ...') clarifies the precise prerequisites that preserve qualification without losing momentum.",
    guided: {
      prompt: "Why does Version B coordinate Section 2 and Section 3 more effectively than Version A?",
      choices: [
        "Version B strips out explicit transitions so readers can reconstruct the connection between transit reliability and commuter credits on their own.",
        "Version B links Section 2's bus gains directly to Section 3's equity safeguards through concessive and conditional syntax.",
        "Version B pivots cleanly away from downtown bus headways so Section 3 functions as a standalone fiscal analysis of regressive taxation.",
      ],
      correct: 1,
      hint: "Look closely at how Version B's first clause echoes Section 2 while signaling a qualification ('Even where ... if ...').",
    },
    practice: {
      prompt: "In Version A, why is the transition sequence 'Furthermore ... Also ... In addition' rhetorically misleading?",
      choices: [
        "Those three transitional words are prohibited at the openings of body paragraphs by formal academic style manuals.",
        "Those additive adverbs belong exclusively to chronological narrative essays rather than multi-section policy arguments.",
        "Additive links suggest parallel agreement while the writer shifts from a gain to an equity objection and prerequisites.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each syntactic or transitional device to the exact argumentative relationship it clarifies between sections.",
      pairs: [
        ["'Even where X succeeds, Y fails unless Z holds.'", "Links prior evidence to a conditional boundary on the claim"],
        ["'That gap in coverage—not the fare itself—drives resistance.'", "Isolates the decisive causal factor while correcting a misconception"],
        ["'Whereas flat tolls penalize outer commuters, tiered credits offset fixed costs.'", "Contrasts a flawed baseline directly against the proposed mechanism"],
        ["'Before revenue can fund rail expansion, baseline bus reliability must stabilize.'", "Establishes temporal and logical sequencing among policy steps"],
      ],
    },
    check: {
      prompt: "A writer bridges from a section on rural hospital closures to a section on telehealth broadband grants: 'Rural clinics face high overhead costs. However, broadband subsidies help remote consultations. Therefore, hospitals should stay open.' Which revision clarifies the exact qualified relationship among claim, reason, and limitation?",
      choices: [
        "Though broadband grants cannot erase fixed clinic overhead, reliable telehealth can sustain specialist triage while regional financing reforms take hold.",
        "Moreover, rural clinics confront heavy fixed overhead costs, and in addition broadband subsidies expand remote consultations, so consequently local hospitals remain open.",
        "Rural clinics confront heavy fixed staffing overhead; nevertheless, expanded broadband grants resolve operational deficits directly and remove the need for financing reform.",
      ],
      correct: 0,
    },
    reteach:
      "When linking major sections of an extended argument, replace generic 'glue words' ('Also', 'Furthermore', 'Next') with relationship-bearing bridges. Try the 'Backward Hook + Logical Pivot' method at the opening of each new section: echo the core concept from the previous section inside a subordinate clause ('While those transit gains address gridlock...'), then pivot in the main clause to the exact relationship—concession, qualification, causal mechanism, or counter-condition. Vary sentence architecture across the paragraph so tight short sentences punctuate complex subordinated chains instead of blurring qualifications together.",
    transfer: {
      setting: "Literary-theory seminar paper",
      prompt: "In an essay on historical memory in public monuments, Section 1 analyzes how inscriptions simplify conflict, and Section 2 turns to interactive digital plaques. Which bridging sentence coordinates both sections without flattening the argument's qualification?",
      choices: [
        "In addition, interactive digital plaques have grown widely popular across municipal parks, and furthermore their QR archives hold far more historical text than cast bronze statues.",
        "If bronze inscriptions compress contested history into one voice, digital plaques widen context—yet only when communities govern the archive instead of corporate vendors.",
        "On the other hand, carved bronze monuments inevitably omit dissenting accounts, so consequently interactive digital plaques resolve public disputes over civic memory cleanly.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which two-sentence bridge across major sections uses varied syntax and precise transitions to preserve qualifications among claim, evidence, and counterclaim?",
      choices: [
        "Standardized exit portfolios capture deep research habits reliably across courses. Also, scoring essays strains local budgets, and furthermore training faculty requires summer hours, so districts should still mandate them.",
        "Although standardized exit portfolios capture research depth more richly than short exams, scoring them strains departmental budgets. However, they remain worthwhile because sustained writing improves college readiness.",
        "While external portfolio audits gauge research depth better than short exams, scoring loads can strain underfunded schools. Regional faculty-scoring consortia ease that bottleneck without diluting shared criteria.",
      ],
      correct: 2,
      rubric: {
        what: "using varied syntax, subordination, and relationship-specific transitions to link major sections and preserve qualifications across an extended argument",
        notYet: "Relies on additive transitions ('also', 'furthermore') that blur distinctions among claims, counterclaims, and conditions across sections.",
        partly: "Uses accurate transitions between adjacent sentences while leaving major section transitions abrupt or flattening key qualifications.",
        yes: "Coordinates major sections seamlessly with varied clause structures and exact logical bridges that keep qualifications and counterclaims sharp.",
      },
    },
  },

  "ccss.ela.w.11-12.1d": {
    materials: "disciplinary tone-calibration scale, environmental-economics commentary draft, and epistemic-qualifier card set",
    stimulus:
      "Environmental Economics Commentary Draft — Carbon Border Adjustment Tariffs\nDraft Paragraph 1: 'It is totally ridiculous to pretend heavy steel exporters will cut emissions out of the goodness of their hearts! Carbon border tariffs obviously crush cheating polluters and force greedy firms to clean up their act.'\nDraft Paragraph 2: 'Evidence from European industrial emissions registries suggests that voluntary decarbonization pledges rarely offset the cost gap between coal-fired blast furnaces and green-hydrogen steelmaking. Under a border carbon adjustment calibrated to verified lifecycle emissions, importing markets can reduce carbon leakage without penalizing low-emission producers, provided that developing-economy exporters receive technical transition credits.'",
    teach:
      "Establishing a formal style and objective tone does not mean writing timidly or stripping away conviction; it means keeping every evaluative judgment accountable to disciplinary evidence and conventions. Draft Paragraph 1 undercuts its own credibility through colloquial intensifiers ('totally ridiculous', 'clean up their act'), exclamation punctuation, and motive-attribution ('greedy firms', 'cheating polluters'). Draft Paragraph 2 makes a stronger, sharper argument inside the conventions of policy economics: it anchors its critique in empirical emissions registries, uses precise domain terminology ('carbon leakage', 'verified lifecycle emissions'), calibrates certainty honestly ('suggests', 'rarely offset'), and names concrete policy conditions rather than attacking opponents' character.",
    guided: {
      prompt: "What distinguishes the authoritative argumentative voice in Draft Paragraph 2 from the polemical style in Draft Paragraph 1?",
      choices: [
        "Draft Paragraph 2 avoids expressing any policy stance so the passage reads like a neutral reference overview of European steel tariffs.",
        "Draft Paragraph 2 substitutes passive voice and technical jargon to sound detached from real industrial or climate outcomes.",
        "Draft Paragraph 2 replaces motive slurs and colloquial hyperbole with emissions-registry attribution and calibrated conditions.",
      ],
      correct: 2,
      hint: "Compare how each paragraph handles evidence, motive-judging adjectives, and precision of economic claims.",
    },
    practice: {
      prompt: "A writer revising Draft Paragraph 1 replaces 'obviously crush cheating polluters' with 'might possibly perhaps reduce some emissions a little bit.' Why does this over-correction still fall short of disciplinary objectivity?",
      choices: [
        "Stacking vague hedges erodes analytical precision and obscures the actual strength of the evidence.",
        "Academic economics style manuals prohibit modal auxiliaries such as 'may', 'can', or 'might' inside formal policy arguments.",
        "Informal Anglo-Saxon modifiers like 'little' and 'some' are ungrammatical in peer-reviewed college-level writing.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each sentence choice by the tonal effect it creates in a formal disciplinary argument.",
      pairs: [
        ["'Registry data indicate a persistent price gap across four quarters.'", "Evidence-anchored formal tone with calibrated certainty"],
        ["'Anyone with common sense can see this loophole is outrageous.'", "Polemical rhetoric that alienates skeptical specialists"],
        ["'In my humble opinion, maybe tariffs could sort of help sometimes.'", "Excessive hedging that blurs the claim's analytical force"],
        ["'While tariff exemptions ease compliance, they invite transshipment risk.'", "Measured concession adhering to policy-analysis conventions"],
      ],
    },
    check: {
      prompt: "In a historical-analysis essay evaluating Reconstruction-era land policy, which sentence sustains the objective voice expected in academic history while advancing an incisive claim?",
      choices: [
        "Federal officials totally blew a once-in-a-lifetime opportunity in 1865 and betrayed newly freed households out of pure political cowardice and partisan weakness.",
        "Rescinding Special Field Order No. 15 without alternative credit foreclosed independent land tenure for thousands of freed households.",
        "Special Field Order No. 15 was issued in January 1865 and later reversed, which many historians regard as probably a somewhat regrettable federal decision.",
      ],
      correct: 1,
    },
    reteach:
      "When tuning your prose to a field's argumentative voice, audit three recurring tone leaks. First, circle every emotional intensifier ('totally', 'obviously', 'shockingly', 'absurd') and motive slur ('greedy', 'lazy', 'blind')—let specific mechanisms and documented outcomes carry the moral weight instead. Second, check the opposite extreme: remove timid throat-clearing ('I feel like', 'it seems to me', 'sort of') that hides your thesis behind mushy hedging. Third, mirror the field's evidentiary verbs: historians write 'corroborates', 'contests', and 'foreclosed'; scientists write 'indicates', 'correlates with', and 'constrains'; literary critics write 'foregrounds', 'destabilizes', and 'registers'.",
    transfer: {
      setting: "Public-health policy brief",
      prompt: "A student editing a brief on municipal lead-pipe replacement encounters this draft line: 'City officials dragged their feet for years while neighborhoods got stuck with totally unacceptable tap water.' Which revision achieves an objective yet forceful public-health voice?",
      choices: [
        "It is honestly disgraceful that municipal leaders ignored hazardous lead service lines in working-class neighborhoods for more than an entire decade.",
        "Perhaps municipal utilities waited somewhat too long to address aging lead service lines, which might possibly worry certain long-term residents.",
        "Multi-year delays in replacing known lead pipes prolonged avoidable neurotoxic exposure despite available federal remediation grants.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which excerpt sustains a formal style and objective disciplinary voice while advancing a clear, evidence-accountable literary argument?",
      choices: [
        "Withholding omniscient commentary in the trial forces readers to weigh testimony directly, showing how procedure masks prejudice.",
        "The author brilliantly demolishes the corrupt courtroom system in the trial scene, proving beyond a shadow of a doubt that legal rituals are completely fake.",
        "I personally believe the trial sequence in this novel works pretty effectively because it kind of reveals to readers that eyewitnesses can sometimes be biased.",
      ],
      correct: 0,
      rubric: {
        what: "establishing and sustaining a formal, evidence-accountable style and objective tone aligned to disciplinary conventions",
        notYet: "Shifts into casual idioms, hyperbolic accusations, exclamation marks, or timid self-referential hedging that undermines scholarly ethos.",
        partly: "Maintains mostly formal diction while allowing isolated colloquialisms, overstated certainty, or vague hedges to blur analytical precision.",
        yes: "Sustains a disciplined, field-appropriate voice that pairs analytical conviction with precise evidence verbs and calibrated epistemic qualifiers.",
      },
    },
  },

  "ccss.ela.w.11-12.1e": {
    materials: "conclusion-audit checklist, right-to-repair policy essay closing drafts, and scope-condition cards",
    stimulus:
      "Extended Argument Closing Drafts — Right-to-Repair Standards for Agricultural and Medical Diagnostics\nThesis Recap: Federal right-to-repair statutes should require equipment manufacturers to supply diagnostic schematics and calibrated replacement parts to certified independent technicians, paired with liability safe harbors when unauthorized software modifications occur.\nClosing Draft A: 'In conclusion, right-to-repair laws are very important. Manufacturers should share schematics and parts with independent technicians, and safe harbors will handle software issues. Also, Congress should reform copyright law for video-game consoles so students can fix broken controllers too.'\nClosing Draft B: 'Mandating schematic and parts access for certified technicians will not eliminate every warranty dispute, nor should it override FDA safety validation for implantable devices. Yet as farm machinery and clinic monitors grow increasingly software-locked, preserving competitive maintenance is no longer a niche consumer preference—it is a test of whether hospitals and independent farms truly own the tools their communities depend on. Establishing clear repair tiers today sets a workable precedent before the next generation of connected infrastructure hardens monopoly bottlenecks into permanence.'",
    teach:
      "An effective closing section in an extended argument neither mechanically repeats the introduction nor smuggles in an unargued new topic at the eleventh hour. Closing Draft A commits both errors: it opens with a wooden summary formula ('In conclusion') and abruptly pivots to video-game consoles, which were never evidenced in the essay. Closing Draft B earns its final authority in three connected moves: it explicitly defines scope boundaries (acknowledging FDA validation limits for implantable devices so the thesis stays credible), synthesizes the deeper principle linking farm tractors and clinic monitors (functional ownership of essential tools), and projects concrete forward implications before software locks entrench repair monopolies.",
    guided: {
      prompt: "Why does Closing Draft B fulfill the rhetorical demands of an extended argument's conclusion better than Closing Draft A?",
      choices: [
        "Draft B sets honest safety limits, synthesizes the shared ownership principle, and projects institutional stakes without straying off-topic.",
        "Draft B echoes the opening thesis verbatim in its lead sentence and expands coverage to consumer electronics for broader policy impact.",
        "Draft B withdraws its original repair mandate in light of FDA safety limits and advises readers to await future hardware standards instead.",
      ],
      correct: 0,
      hint: "Notice how Draft B handles both the limits of the claim and the broader institutional consequences of the evidence already presented.",
    },
    practice: {
      prompt: "In Closing Draft B, what does naming the FDA validation exception for implantable devices accomplish rather than weakening the essay's final force?",
      choices: [
        "It signals that clinical equipment should be carved out completely from every federal right-to-repair bill.",
        "It clarifies where the claim's reach stops, strengthening trust in the remaining policy judgment.",
        "It redirects the essay's conclusion away from software diagnostics toward pharmaceutical oversight right at the close.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each concluding move to its diagnostic quality in an extended Grade 11–12 argumentative essay.",
      pairs: [
        ["Naming where the proposed rule should NOT apply (e.g., implantable medical safety)", "Honest scope boundary that fortifies credibility"],
        ["Introducing video-game controller copyright in the last two sentences", "Unsupported tangent that fractures argumentative unity"],
        ["Linking tractor downtime and hospital monitors to functional ownership", "Higher-order synthesis that elevates prior evidence"],
        ["Restating the three body topic sentences identically after 'In conclusion'", "Mechanical recap that adds zero interpretive closure"],
      ],
    },
    check: {
      prompt: "An essay argues that state universities should replace legacy admissions preferences with socioeconomic adversity indices. Which concluding move follows logically from and supports that argument?",
      choices: [
        "Pivot smoothly into a secondary call to abolish Division I athletic scholarships across flagship public universities as an additional fairness reform.",
        "Close by apologizing that university admissions remains far too multifaceted for any single institutional policy change to improve equitable access.",
        "Concede that ending legacy tips alone cannot fix K–12 funding gaps, while showing how aligning criteria with stated merit missions rebuilds trust.",
      ],
      correct: 2,
    },
    reteach:
      "When your final paragraph stalls out into a repetitive summary, answer three synthesis questions on scratch paper before rewriting. First: 'If my reader accepts my claim, what changes in practice or principle?' Second: 'Where does my argument deliberately stop—what related issue does it NOT claim to solve?' Third: 'What happens if institutions postpone this decision?' Weaving those three answers together produces a conclusion that feels earned by your body paragraphs rather than tacked on after 'In conclusion'.",
    transfer: {
      setting: "Constitutional law capstone closing",
      prompt: "A senior completes an argument that municipal police departments should obtain judicial warrants before querying commercial geofence location databases. Which concluding passage best reflects both the force and limits of that case?",
      choices: [
        "Geofence warrants preserve exigent-rescue exceptions while keeping routine commercial phone pings from turning into warrantless neighborhood dragnets.",
        "In summary, commercial geofence warrants protect Fourth Amendment privacy, keep municipal departments accountable, and show why schools should ban student smartwatches during exams.",
        "Because commercial location analytics evolve rapidly each year, constitutional courts may never resolve geofence disputes cleanly, leaving individuals to manage smartphone GPS privacy themselves.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which closing strategy earns the strongest summative judgment for an extended argument on regional wildfire insurance pools?",
      choices: [
        "Recap each body paragraph's actuarial loss figures in reverse order, weave in an inspiring quotation about rural resilience, and close on an open rhetorical question.",
        "Note that risk pools cannot replace updated building codes, link transparent pricing to mortgage stability, and warn of tax-base erosion if insurers exit.",
        "Introduce a fresh legislative proposal for federal coastal flood-insurance restructuring so readers see how wildfire coverage parallels Atlantic hurricane reinsurance.",
      ],
      correct: 1,
      rubric: {
        what: "crafting a concluding section that follows logically from the argument, articulates broader implications, and defines honest limits without introducing unsupported claims",
        notYet: "Ends abruptly, mechanically recaps earlier sentences verbatim, or introduces a fresh, unargued topic in the final paragraph.",
        partly: "Connects back to the thesis and notes a general implication, while overlooking scope limits or relying on broad truisms.",
        yes: "Synthesizes the argument's deeper stakes, names calibrated scope boundaries, and projects earned implications rooted directly in the paper's evidence.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE / EXPLANATORY WRITING (7 skills)
  // =========================================================================

  "ccss.ela.w.11-12.2": {
    materials: "explanatory integration rubric, urban heat-island data dossier, and source-verification checklist",
    stimulus:
      "Explanatory Dossier Draft — How Municipal Heat-Island Interventions Interact\nAvailable Source Facts:\n- NOAA satellite thermal scan: Dark asphalt roofs reach 155°F on July afternoons, whereas high-albedo white membranes average 108°F.\n- Municipal hydrology study: Permeable interlocking pavers absorb 72% of storm runoff while lowering surface temperatures 6–9°F through evaporative cooling, though winter freeze-thaw cycles increase maintenance costs.\n- Urban forestry census: Mature shade canopies lower pedestrian-level air temperature by up to 7°F, yet take 15–20 years to reach full crown cover.\nDraft Excerpt: 'Cities get dangerously hot in summer, so city councils must stop wasting money on paved parking lots and immediately plant trees everywhere. High-albedo roofs also reflect light, and permeable pavers soak up rain.'",
    teach:
      "An integrated explanatory text turns complex, multi-variable data into a verifiable, coherent account rather than either a loose pile of facts or a disguised opinion piece. The draft excerpt slips into persuasive advocacy ('must stop wasting money', 'immediately plant trees everywhere') while leaving three separate mechanisms disconnected. Strong Grades 11–12 informative writing selects exact, checkable figures, organizes mechanisms around how they complement and constrain one another—immediate surface reflectivity from cool roofs, mid-term storm-cooling trade-offs from permeable pavers, and delayed pedestrian-level cooling from mature trees—and lets the reader trace every claim back to measurable evidence.",
    guided: {
      prompt: "Which revision plan transforms the draft excerpt into an integrated, verifiable explanatory account?",
      choices: [
        "Preserve the urgent mandate telling city councils to plant street trees immediately, and weave in firsthand narratives from summer heatwave emergency rooms.",
        "Remove advocacy language, group all three methods by timescale and thermal mechanism, and embed verified metrics with each constraint.",
        "List every raw NOAA satellite measurement and urban-forestry spreadsheet column alphabetically without interpretive prose so readers assemble their own synthesis.",
      ],
      correct: 1,
      hint: "Focus on keeping the purpose explanatory (not advocacy) and showing how the three measured mechanisms work together across different timescales.",
    },
    practice: {
      prompt: "Why is including the 15-to-20-year tree-maturation timeline and winter freeze-thaw maintenance note essential to the accuracy of an explanatory text on urban cooling?",
      choices: [
        "Because formal informative genres mandate pairing every positive engineering measurement with an equal number of critical drawbacks.",
        "Because highlighting long-term upkeep liabilities nudges municipal taxpayers to oppose capital grants for green infrastructure.",
        "Because omitting physical constraints distorts how the three methods complement one another across immediate and long-term horizons.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each editorial choice in an informative dossier to the explanatory standard it upholds.",
      pairs: [
        ["Grouping cool roofs, permeable pavers, and canopies by cooling timescale", "Organizes complex variables into an analytical framework"],
        ["Citing exact NOAA surface temperatures (155°F vs. 108°F)", "Provides verifiable, checkable quantitative anchors"],
        ["Replacing 'councils must stop wasting money' with 'planners weigh trade-offs'", "Maintains explanatory objectivity rather than persuasive drift"],
        ["Explaining how evaporative cooling pairs with canopy shade", "Analyzes interactions instead of listing isolated trivia"],
      ],
    },
    check: {
      prompt: "Which topic sentence best opens a body section synthesizing the three cooling mechanisms from the dossier?",
      choices: [
        "Because cool roofs cut peak heat right away while canopies need decades to mature, cities pair rapid surface retrofits with tree planting.",
        "Shade trees clearly outrank every rival remedy for July heatwaves, even though reflective roof membranes and permeable pavers appear in some neighborhoods.",
        "Municipal sustainability offices rely on three distinct cooling technologies, and environmental agencies have published separate statistics describing each surface type.",
      ],
      correct: 0,
    },
    reteach:
      "Think of an integrated explanatory text as a schematic diagram written in prose: a reader should understand not only what each component is, but how the components interact and where each measurement came from. Run two checks on every paragraph. First, run the 'Advocacy Filter': strike verbs like 'must', 'should', or 'recklessly' that sneak an argument into an explanation. Second, run the 'Interaction Check': verify that you are not stacking isolated fact sentences ('Roof X reflects light. Paver Y drains water.'), but showing how factor A compensates for factor B's timescale, cost, or physical boundary.",
    transfer: {
      setting: "Biotechnology explainer article",
      prompt: "A student writes an explanatory feature on mRNA, viral-vector, and protein-subunit vaccine platforms using peer-reviewed trial tables. Which approach demonstrates integrated explanatory craft?",
      choices: [
        "Argue forcefully that mRNA synthesis renders older vaccine technologies obsolete and urge health ministries to discontinue protein-subunit manufacturing.",
        "Compare all three platforms across shared criteria—antigen delivery, cold-chain storage, and lead time—anchored in verified trial metrics.",
        "Draft three standalone lab summaries adapted directly from separate manufacturer fact sheets without analyzing how freezer constraints affect rural clinics.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which paragraph achieves accurate, well-selected, analytically integrated explanatory prose using the urban heat-island dossier?",
      choices: [
        "Dark asphalt reaches 155°F on July afternoons, permeable pavers absorb 72% of stormwater runoff, and newly planted street trees require twenty years to form shade. City councils obviously need to stop paving parking lots and fund aggressive summer cooling projects right now before urban heatwaves worsen further.",
        "Urban heat islands develop whenever expanding cities replace natural ground cover with dense concrete highways, parking decks, and dark commercial rooftops. High-albedo roof membranes are coated white to reflect sunlight, permeable pavers contain gravel gaps between interlocking blocks, and neighborhood shade trees cool residential sidewalks.",
        "Urban cooling plans pair complementary mechanisms across timescales. High-albedo roofs cut peak roof heat immediately (108°F vs. 155°F on dark asphalt), while permeable pavers add 6–9°F evaporative cooling and 72% runoff capture despite freeze-thaw upkeep. Mature tree canopies then reduce pedestrian air heat by up to 7°F over 15–20 years.",
      ],
      correct: 2,
      rubric: {
        what: "selecting verifiable evidence, organizing multi-variable concepts systematically, and analyzing relationships clearly in an explanatory text",
        notYet: "Lists disconnected facts without analytical synthesis or slips into persuasive advocacy unsupported by balanced operational context.",
        partly: "Reports accurate domain facts in logical sections while leaving key interactions, constraints, or source attributions implicit.",
        yes: "Synthesizes verified quantitative and qualitative details into a coherent, objective analytical account that readers can follow and check.",
      },
    },
  },

  "ccss.ela.w.11-12.2a": {
    materials: "cumulative-architecture outline board, grid-storage briefing packet, and table-integration checklist",
    stimulus:
      "Technical Briefing Outline — Grid-Scale Energy Storage Technologies\nDraft Section Order (Scrambled):\n- Section A: Comparison table of capital cost per megawatt-hour and siting constraints across four states.\n- Section B: Why solar and wind output fluctuates hourly across evening demand ramps (the 'duck curve').\n- Section C: How round-trip efficiency differs between lithium-iron-phosphate (LFP) battery banks (85–90%) and closed-loop pumped-hydro reservoirs (70–80%).\n- Section D: How dispatchable storage decouples electricity generation from peak consumption.",
    teach:
      "A cumulative explanation sequences concepts like load-bearing architecture: every section supplies the exact prerequisite knowledge a reader needs to interpret the next section without backtracking. In the scrambled grid-storage outline, opening with Section A's regional cost table leaves readers bewildered because they do not yet know why utilities buy storage or how battery banks differ from pumped-hydro reservoirs. Reordering the briefing into B → D → C → A creates a unified build: first establish the intermittency problem (B), then define the dispatchable-storage function (D), next compare physical mechanisms and round-trip efficiency (C), and finally deploy the cost-and-siting comparison table (A) right when readers possess the concepts to interpret every column.",
    guided: {
      prompt: "Which section sequence creates a truly cumulative explanation where each section equips the reader for what follows?",
      choices: [
        "Section A → Section C → Section B → Section D",
        "Section D → Section A → Section B → Section C",
        "Section B → Section D → Section C → Section A",
      ],
      correct: 2,
      hint: "Start with the physical grid problem that creates demand for storage, define what storage does, compare technologies, and close with the siting-and-cost table.",
    },
    practice: {
      prompt: "Where and how should the writer integrate the comparison table from Section A so that graphics and formatting reinforce the cumulative prose rather than clutter it?",
      choices: [
        "Place the table after explaining LFP and pumped-hydro mechanics, label units clearly, and unpack its key trade-off in prose.",
        "Place the raw regional cost table on page 1 ahead of the introduction so readers scan every capital number before encountering technical definitions.",
        "Eliminate the prose discussion of topographic siting limits so the standalone cost-and-efficiency columns carry the section without textual repetition.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural element of a cumulative technical briefing to the reader need it satisfies at that point in the sequence.",
      pairs: [
        ["Opening diagram of evening solar drop vs. demand spike", "Establishes why grid intermittency requires storage"],
        ["Section heading: 'Dispatchable Storage: Decoupling Supply from Peak Load'", "Signals the core conceptual bridge before naming hardware"],
        ["Side-by-side table of efficiency, duration, and elevation requirements", "Condenses multi-attribute comparisons after definitions are established"],
        ["Callout footnote defining 'round-trip efficiency' on first mention", "Prevents terminology bottlenecks without derailing paragraph flow"],
      ],
    },
    check: {
      prompt: "A writer explaining how public transit fare-capping works puts the section 'Accounting Software Integration with Municipal Banks' before 'What Fare-Capping Means for Weekly Riders.' Why does that ordering break cumulative clarity?",
      choices: [
        "Because technical banking software protocols belong strictly in confidential appendices rather than public policy explainers for adult readers.",
        "Because readers cannot see why ledgers must track rolling 7-day caps before learning how fare-capping works for riders.",
        "Because effective explanatory policy briefings must always sequence subtopics chronologically from oldest institutional milestone to newest.",
      ],
      correct: 1,
    },
    reteach:
      "Test any explanatory outline with the 'Prerequisite Dependency Check.' Write each planned section title on an index card and ask for card #2, #3, and #4: 'What exact term, cause, or problem must my reader already hold in mind to understand this card?' If card #2 mentions 'round-trip efficiency' or 'dispatchable reserves' before card #3 defines them, swap the order or promote the definition forward. Treat tables, subheadings, and callout boxes as load-bearing joints—introduce each visual before it appears and explain the pattern it proves right afterward.",
    transfer: {
      setting: "Environmental impact briefing",
      prompt: "You are structuring a multi-section explainer on coastal wetland carbon sequestration ('blue carbon') for municipal planners, including a salinity-vs.-methane chart. Which cumulative sequence builds most effectively?",
      choices: [
        "1) Municipal shoreline zoning tax credits and credit-pricing models; 2) Salinity-vs.-methane comparison chart; 3) Basic definition of anaerobic marsh soils; 4) Historical coastal restoration map.",
        "1) Annotated aerial gallery of Atlantic salt marshes and tidal creeks; 2) Chronological list of international climate treaties; 3) Anaerobic soil decomposition chemistry; 4) Salinity-vs.-methane comparison chart.",
        "1) Anaerobic marsh carbon trapping; 2) Tidal salinity suppressing methane (with chart); 3) Levee removal shifting salinity; 4) Municipal carbon-credit accounting.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which organizational blueprint best demonstrates cumulative structuring and purposeful formatting for an explanatory report on CRISPR agricultural drought traits?",
      choices: [
        "Frame crop-water stress, map stomatal genes with a diagram, contrast editing vs. crossbreeding in a table, then review regulatory timelines.",
        "Open with recent European regulatory court rulings on gene-edited seed patents, place an unlabeled pathway diagram at the end for visual balance, and define leaf stomata in section five.",
        "Organize four self-contained topic essays designed to be read in any arbitrary sequence, omitting subheadings and comparison tables so the narrative prose stays uninterrupted.",
      ],
      correct: 0,
      rubric: {
        what: "sequencing complex explanatory sections cumulatively and integrating formatting, tables, or diagrams so every element builds on what precedes it",
        notYet: "Presents sections in an order that presupposes undefined concepts or inserts tables and headings without connecting them to the prose.",
        partly: "Follows a mostly logical topic progression while placing one technical detail prematurely or leaving a graphic under-explained.",
        yes: "Builds a tight cumulative progression where every section, heading, and graphic supplies the exact foundation needed for the section that follows.",
      },
    },
  },

  "ccss.ela.w.11-12.2b": {
    materials: "consequential-detail filter chart, radiocarbon calibration notes, and audience-calibration rubric",
    stimulus:
      "Science-History Explainer Notes — Calibrating Radiocarbon Dates with Tree Rings\nTopic Focus: Why raw carbon-14 ages diverge from calendar years and how dendrochronology calibrates them.\nCandidate Details in Writer's Research Folder:\n(1) Willard Libby won the 1960 Nobel Prize in Chemistry and enjoyed gardening in his spare time.\n(2) Atmospheric carbon-14 ratios fluctuate over millennia due to solar cycles and geomagnetic shifts, so assuming a flat historical baseline skews raw dates by centuries.\n(3) Extended definition: Dendrochronology matches overlapping annual growth-ring sequences from living bristlecone pines and subfossil European oaks back more than 13,000 years.\n(4) Concrete calibration example: A wooden beam with a raw radiocarbon age of 3,300 BP calibrates to roughly 1610–1520 BCE on the IntCal20 curve, shifting its alignment with Bronze Age Mediterranean chronologies.\n(5) Quotation from archaeologist Dr. Lena Kovacs: 'Without the calibration curve, a raw radiocarbon lab number is a physical measurement, not yet a calendar date.'",
    teach:
      "Thorough development in a demanding Grades 11–12 explanation is not about dumping every note from a research folder onto the page—it is about deciding which ideas are consequential enough to earn full space. Detail (1) about Libby's gardening hobby is biographical trivia that steals word count from the mechanism. Details (2) through (5), by contrast, work as an interlocking toolkit: (2) names the physical cause of raw-age drift, (3) offers an extended definition of dendrochronology calibrated to an informed non-specialist reader, (4) anchors the abstract curve in a concrete Bronze Age timber example, and (5) synthesizes the distinction through an authoritative specialist quotation.",
    guided: {
      prompt: "Which subset of notes from the research folder deserves primary development space to explain radiocarbon calibration thoroughly to an educated general audience?",
      choices: [
        "Details (2), (3), (4), and (5), pairing physical cause, extended definition, worked calibration case, and expert distinction.",
        "Details (1), (2), and (5) only, since biographical human interest engages lay readers more effectively than numerical calibration cases.",
        "Details (1) and (4) only, since combining Nobel credentials with one Bronze Age date range lets readers deduce tree-ring methods independently.",
      ],
      correct: 0,
      hint: "Keep the details that directly explain WHY calibration is needed, HOW tree rings build the reference scale, and WHAT difference it makes to a real artifact.",
    },
    practice: {
      prompt: "What distinct explanatory value does Detail (4)—the Bronze Age wooden beam example—add beyond Detail (2)'s general statement that raw dates skew by centuries?",
      choices: [
        "It eliminates any need to explain dendrochronology by implying that bristlecone pines grew near Bronze Age Mediterranean sites.",
        "It grounds the abstract curve in a concrete reading whose calibrated calendar range shifts historical synchronization.",
        "It demonstrates that radiocarbon laboratory measurements are too imprecise for archaeologists examining ancient timber structures.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each development technique from the radiocarbon notes by the exact instructional job it performs for the reader.",
      pairs: [
        ["Explaining solar-cycle fluctuations in atmospheric C-14", "Establishes the consequential physical cause"],
        ["Unpacking overlapping bristlecone and subfossil oak ring sequences", "Provides an extended definition of the calibration method"],
        ["Tracing a 3,300 BP beam to 1610–1520 BCE on IntCal20", "Grounds abstract mechanics in a concrete worked case"],
        ["Quoting Dr. Kovacs on lab measurements vs. calendar dates", "Distills the central methodological distinction via authority"],
      ],
    },
    check: {
      prompt: "Suppose a writer is adapting the radiocarbon explainer specifically for AP Chemistry students rather than a general humanities journal. Which development shift best calibrates content depth to that audience's prior knowledge?",
      choices: [
        "Remove the quantitative decay-rate and isotope-ratio explanation and expand biographical stories detailing Willard Libby's Chicago laboratory life.",
        "Substitute simplified analogies designed for middle-school readers so technical terms like isotope ratios never slow reading comprehension.",
        "Trim basic half-life definitions students already know and expand mass-spectrometry C-14/C-12 ratios and reservoir offsets.",
      ],
      correct: 2,
    },
    reteach:
      "When deciding what deserves space in a dense explanation, apply the 'Load-Bearing Test' to every note before drafting. Ask: 'If I cut this detail, does my reader lose a link in understanding how the phenomenon actually works or why it matters?' Biographical color, tangential statistics, and dictionary definitions of words your audience already knows fail that test. Consequential causes, extended definitions of unfamiliar mechanisms, one crisp worked numerical or historical example, and a tight expert quotation that crystallizes a hard distinction always earn their room.",
    transfer: {
      setting: "Economics explainer memo",
      prompt: "A student explaining why nominal GDP growth can diverge from median household purchasing power has five notes. Which selection provides the most consequential, audience-ready development?",
      choices: [
        "An extended GDP deflator vs. CPI contrast, a concrete year where profits lifted GDP while rent cut median wages, and a brief economist quote on skewness.",
        "The exact date Simon Kuznets testified to Congress, the headquarters address of the Bureau of Economic Analysis, and a standard dictionary entry for 'currency'.",
        "A chronological table listing twelve consecutive quarterly nominal GDP growth figures without unpacking inflation deflators, wage distribution, or housing weights.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which paragraph demonstrates thorough, well-prioritized development of a consequential explanatory concept using extended definition, concrete detail, and purposeful quotation?",
      choices: [
        "Willard Libby was a celebrated chemist who enjoyed tending backyard vegetable gardens and earned the 1960 Nobel Prize for inventing radiocarbon dating at the University of Chicago. Modern researchers now consult updated computer calibration curves like IntCal20 whenever they inspect wooden beams from ancient sites so museum timelines remain reliable for history textbooks.",
        "Raw radiocarbon ages diverge from calendar years because solar cycles alter atmospheric C-14. Through dendrochronology—overlapping growth rings across bristlecone pines and subfossil oaks spanning 13,000 years—labs map ratios to calendar eras. On IntCal20, a 3,300 BP beam calibrates to 1610–1520 BCE; as Dr. Kovacs notes, 'a raw radiocarbon lab number is a physical measurement, not yet a calendar date.'",
        "Dendrochronology refers broadly to examining concentric annual growth rings inside fallen tree trunks across temperate forests. Older trees add one new layer each growing season, and European and California laboratories store thousands of preserved oak and pine cross-sections. Several prominent archaeologists frequently emphasize in interviews that calibration graphs help universities interpret ancient artifacts.",
      ],
      correct: 1,
      rubric: {
        what: "developing an explanatory topic thoroughly with consequential facts, extended definitions, concrete worked details, and well-chosen quotations calibrated to audience",
        notYet: "Pads paragraphs with peripheral trivia or thin dictionary definitions while leaving the core mechanism under-explained.",
        partly: "Includes relevant facts and one helpful example, while either overloading minor details or under-developing the central mechanism.",
        yes: "Selects high-leverage causes, extended definitions, concrete illustrations, and incisive quotations calibrated precisely to the target audience.",
      },
    },
  },

  "ccss.ela.w.11-12.2c": {
    materials: "logical-relationship syntax chart, monetary-policy draft excerpt, and conditional-connector strips",
    stimulus:
      "Macroeconomics Explanatory Draft — How Central-Bank Rate Changes Transmit Through an Economy\nVersion 1: 'The central bank raises its overnight benchmark rate. Next, banks charge higher mortgage interest. Then, home construction slows down. Also, employers hire fewer workers. Therefore, inflation drops right away.'\nVersion 2: 'When a central bank raises its overnight benchmark rate, commercial borrowing costs adjust almost immediately across Treasury yields and new mortgage quotes; however, real-economy spending responds on a much slower, uneven lag. Because existing homeowners holding fixed-rate mortgages are largely insulated from new borrowing rates, residential construction contracts far sooner than aggregate household consumption—a staggered transmission delay that explains why headline inflation often persists for several quarters after tightening begins.'",
    teach:
      "Connecting complex ideas in Grades 11–12 writing means choosing transitions and clause structures that keep conditions, lags, and asymmetries visible instead of flattening them into a simplistic domino chain. Version 1 uses mechanical sequence words ('Next', 'Then', 'Also', 'Therefore') that falsely imply instant, uniform cause and effect ('drops right away'). Version 2 uses varied syntax—a temporal-causal opener ('When ...'), an adversative semicolon pivot ('; however, ...'), a causal subordinate clause explaining an asymmetric exception ('Because existing homeowners holding fixed-rate mortgages are largely insulated...'), and a summarizing appositive dash phrase ('—a staggered transmission delay that explains why...')—to show readers both the mechanism and the exact condition that slows it down.",
    guided: {
      prompt: "How does Version 2 improve the clarity and intellectual accuracy of the monetary-policy explanation compared with Version 1?",
      choices: [
        "Version 2 removes mortgage-market references altogether so the explanation concentrates exclusively on short-term Treasury yields.",
        "Version 2 swaps flat sequential markers for adversative, causal, and appositive syntax preserving lags and fixed-rate insulation.",
        "Version 2 relies on uniform single-clause sentences throughout to imitate the linear precision of an experimental lab protocol.",
      ],
      correct: 1,
      hint: "Compare how Version 1's 'Next ... Then ... Therefore' treats timing versus how Version 2 marks the gap between immediate bond yields and delayed household spending.",
    },
    practice: {
      prompt: "In Version 2, what structural role does the summarizing dash phrase '—a staggered transmission delay that explains why headline inflation often persists' perform?",
      choices: [
        "It inserts a secondary digression examining seasonal labor shortages in residential housing construction.",
        "It concedes that overnight benchmark interest rates exert zero measurable influence over multi-year inflation trends.",
        "It names the preceding asymmetric mechanism and links it directly to the persistent-inflation outcome.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each syntactic connector to the precise explanatory relationship it expresses without oversimplifying.",
      pairs: [
        ["'Whereas A reacts within days, B adjusts only as contracts renew.'", "Contrasts differential rates of change across sectors"],
        ["'Provided that supply chains remain intact, lower demand eases prices.'", "Marks a necessary external condition governing a causal link"],
        ["'In proportion to the debt-to-income ratio, rate spikes curb outlays.'", "Signals a scaled, non-binary relationship rather than an all-or-nothing trigger"],
        ["'Even after output cools, wage settlements often reflect prior price surges.'", "Clarifies a temporal lag that complicates simple cause and effect"],
      ],
    },
    check: {
      prompt: "A biology explainer draft reads: 'Ocean temperatures rise. Also, coral expels symbiotic algae. Next, reefs bleach. However, some heat-tolerant species survive.' Which revision clarifies the conditional and threshold relationships most accurately?",
      choices: [
        "Once anomalies stay above seasonal thresholds for weeks, corals expel algae; yet bleaching varies across species and currents, letting resilient reefs recover if water cools.",
        "Ocean surface temperatures climb steadily across tropical latitudes, and therefore reef corals expel symbiotic algae, and furthermore reefs bleach right away, although in addition several species survive.",
        "Because global ocean temperatures rise gradually every decade, every coral colony along shallow reefs bleaches uniformly and permanently regardless of species heat tolerance or local upwelling currents.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you see a paragraph lined up with 'First / Next / Then / Also / Therefore', suspect that complex reality has been flattened into a toy staircase. Ask four precision questions about the link between idea A and idea B: Does B happen immediately or after a lag? Does B happen always, or only when condition C holds? Do two sub-groups react differently? Does B feed back into A? Then pick the exact clause frame that encodes that answer—'Once X crosses threshold Y...', 'Provided that...', 'Whereas group 1..., group 2...', or a resumptive appositive ('—a feedback loop that...').",
    transfer: {
      setting: "Climate-hydrology report",
      prompt: "An environmental-science student connects two sections: (1) earlier spring snowmelt shifts peak river flow into April, and (2) municipal reservoirs built for historic June snowmelt must spill water early for flood safety, leaving less irrigation supply in August. Which transition-rich sentence links both sections without oversimplifying?",
      choices: [
        "First mountain snow melts much earlier during April warming spells, and also county water districts spill excess reservoir volume downstream, and therefore valley farms face total water shortages every August.",
        "Though earlier April runoff lifts spring flow, flood rules force June-calibrated reservoirs to spill surplus early—tightening August irrigation even in normal snow years.",
        "Regional mountain snowpack now arrives in downstream channels during April; moreover, flood-control reservoirs release surplus water over spillways, so total winter precipitation must have declined sharply.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which two-sentence explanatory bridge links two sections of an immunology essay while keeping conditional nuance and varied syntax intact?",
      choices: [
        "Memory B cells store specific antibody blueprints after initial vaccination or recovery. Next, a newly mutated respiratory variant arrives in the population. Also, older circulating antibodies bind its outer spike poorly, and therefore protective immunity collapses completely.",
        "Memory B cells retain antibody blueprints for years following exposure; however, circulating viruses mutate constantly across seasons, and furthermore cellular T lymphocytes also participate in immune defense, so consequently vaccinated populations remain broadly protected.",
        "While surface-protein mutations can erode neutralizing antibodies, T-cell memory often targets conserved internal regions. That split explains why variants can lift mild infections even as severe hospitalization stays low.",
      ],
      correct: 2,
      rubric: {
        what: "using varied transitions, subordination, and summarizing syntax to connect complex ideas while preserving lags, thresholds, and qualifying conditions",
        notYet: "Chains complex ideas with simplistic sequence or additive markers ('next', 'also', 'therefore') that imply false immediacy or uniformity.",
        partly: "Uses accurate transitions between pairs of ideas while occasionally compressing conditional boundaries or repeating one clause structure.",
        yes: "Deploys varied syntax and relationship-exact transitions that link major explanatory sections while keeping lags, thresholds, and asymmetries clear.",
      },
    },
  },

  "ccss.ela.w.11-12.2d": {
    materials: "precision-and-analogy worksheet, genomics explainer drafts, and analogy-boundary checklist",
    stimulus:
      "Science-Journalism Draft — Explaining CRISPR Base Editing to Informed Lay Readers\nDraft A: 'CRISPR base editing is basically tiny molecular scissors that chop up broken stuff in your DNA book and glue completely brand-new chapters back together.'\nDraft B: 'Conventional CRISPR-Cas9 acts like molecular scissors, introducing double-strand breaks across both rails of the DNA helix that cells then patch—sometimes unpredictably. Base editing works closer to a precision pencil-and-eraser chemical reaction: a tethered deaminase enzyme converts a single target nucleotide (for example, cytosine to thymine) without severing the DNA backbone. Like any analogy, the pencil image has a clear limit: base editors cannot insert long new genes or fix every letter swap, only specific single-base transitions within a narrow catalytic window.'",
    teach:
      "Making an unfamiliar technical concept accessible to non-specialists requires pairing exact domain terminology with a carefully bounded analogy—never replacing accuracy with sloppy cartoons. Draft A introduces two scientific errors through loose metaphor: base editing does NOT cut both strands ('molecular scissors') and does NOT swap 'brand-new chapters'. Draft B manages complexity cleanly: it retains exact vocabulary ('double-strand breaks', 'deaminase enzyme', 'single target nucleotide', 'DNA backbone'), uses a sharp contrasting analogy ('molecular scissors' vs. 'precision pencil-and-eraser chemical reaction') to clarify the functional difference, and explicitly states where the analogy breaks down so readers do not overgeneralize.",
    guided: {
      prompt: "Why does Draft B manage technical complexity far more accurately than Draft A while staying genuinely accessible to non-specialists?",
      choices: [
        "Draft B avoids analogies completely because figurative comparisons always introduce scientific error into explanatory prose.",
        "Draft B swaps exact terms like 'nucleotide' for everyday words like 'stuff' so lay readers never encounter unfamiliar vocabulary.",
        "Draft B pairs exact biochemical terms with a targeted contrasting analogy and explicitly marks where the analogy's accuracy ends.",
      ],
      correct: 2,
      hint: "Look at how Draft B handles both exact terminology ('deaminase', 'nucleotide') and the explicit boundary placed on the pencil-and-eraser comparison.",
    },
    practice: {
      prompt: "In Draft B, what conceptual error could readers form if the writer omitted the final sentence noting the analogy's limit?",
      choices: [
        "Readers might assume base editors can freely insert long DNA sequences just as a pencil writes whole paragraphs.",
        "Readers might mistakenly conclude that cellular DNA possesses neither a chemical sugar-phosphate backbone nor discrete nucleotide bases.",
        "Readers might mistakenly infer that conventional CRISPR-Cas9 relies on literal metallic scissors observable under basic classroom microscopes.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each explanatory language move to the complexity-management goal it accomplishes.",
      pairs: [
        ["Contrasting 'molecular scissors' (Cas9) with 'pencil-and-eraser' (base editing)", "Distinguishes two closely related mechanisms intuitively"],
        ["Naming 'deaminase enzyme' and 'cytosine to thymine' alongside plain verbs", "Preserves disciplinary accuracy while scaffolding new vocabulary"],
        ["Noting 'base editors cannot insert long new genes'", "Sets an explicit boundary so the analogy never misleads"],
        ["Replacing 'broken stuff in your DNA book' with 'single target nucleotide'", "Eliminates vague informal substitutes that blur mechanism"],
      ],
    },
    check: {
      prompt: "A writer explaining public-key encryption writes: 'Public-key cryptography is like a mailbox with an open mail slot anyone can drop a letter into, but only the owner holds the physical key to unlock the back door—though unlike a metal box, the mathematical lock protects message confidentiality through one-way prime factorization rather than physical steel.' Why is this explanation effective?",
      choices: [
        "It conceals the mathematical foundation behind familiar domestic imagery so lay readers never encounter terms like prime factorization.",
        "It pairs an intuitive asymmetry analogy with exact vocabulary and marks where the physical image diverges from math.",
        "It depends strictly on formal algebraic notation assuming every reader has already completed undergraduate number-theory coursework.",
      ],
      correct: 1,
    },
    reteach:
      "Good analogies are training wheels, not substitutes for the bicycle. Whenever you draft a metaphor or analogy to demystify a tough mechanism—whether in genetics, economics, or computer architecture—apply the 'Term + Bridge + Boundary' formula. First, introduce the real domain term cleanly in context ('epigenetic methylation', 'liquidity trap', 'packet switching'). Second, offer one crisp comparison that illuminates the exact structural relationship that confuses newcomers. Third, add one brief boundary clause naming what the real system does differently from the familiar object so your metaphor clarifies without distorting.",
    transfer: {
      setting: "Neuroscience museum wall text",
      prompt: "An exhibition writer must explain 'synaptic pruning' in adolescent brains to high-school visitors without implying brain damage. Which draft applies precise vocabulary and a bounded comparison most responsibly?",
      choices: [
        "Synaptic pruning is basically your teenage brain wiping outdated junk files off an overloaded hard drive so your memory stops glitching, freezing up, or slowing down during difficult school exams and daily sports.",
        "Synaptic pruning designates the selective microglia-mediated phagocytosis of underutilized dendritic spines during late cortical maturation, accompanied by progressive axonal myelination across frontoparietal association tracts.",
        "Adolescent synaptic pruning resembles a transit planner retiring unused side lines to speed busy routes—yet unlike permanent demolition, neural pruning sharpens active pathways while keeping lifelong plasticity.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which passage best combines domain-specific precision and a carefully bounded analogy to explain 'inflation inertia' in an economics explainer?",
      choices: [
        "'Inflation inertia' acts like a freight train rolling forward after throttle eases—yet unlike physical friction, price inertia reflects wage contracts and expectations, so credible policy signals can shorten braking distance.",
        "Inflation inertia is basically when grocery and gasoline prices behave like a stubborn toddler who keeps sprinting wildly down supermarket aisles for hours even after exhausted parents firmly tell them to stop running around.",
        "Inflation inertia denotes statistically significant autoregressive persistence within headline and core Consumer Price Index series generated primarily through backward-indexed nominal wage contracts and menu-cost rigidities.",
      ],
      correct: 0,
      rubric: {
        what: "pairing precise domain-specific vocabulary with carefully bounded analogies, metaphors, or similes to clarify complex ideas without distortion",
        notYet: "Uses either opaque jargon without explanation or loose everyday metaphors that introduce factual inaccuracies about the mechanism.",
        partly: "Combines clear domain terms with a helpful comparison while leaving the limits of the analogy unstated.",
        yes: "Integrates exact disciplinary vocabulary with an illuminating comparison and explicitly marks the analogy's boundary to protect technical accuracy.",
      },
    },
  },

  "ccss.ela.w.11-12.2e": {
    materials: "historiographical register guide, Bretton Woods briefing excerpts, and discipline-conventions matrix",
    stimulus:
      "Historiography Briefing Draft — The 1944 Bretton Woods Monetary Conference\nExcerpt A: 'Back in July 1944, delegates from 44 Allied nations hung out at a fancy New Hampshire resort to cook up a brand-new world money plan. Honestly, John Maynard Keynes had a much cooler vision with his global currency idea, yet the Americans flexed their financial muscle and got their way.'\nExcerpt B: 'Convening in July 1944 amid ongoing wartime devastation, delegates from forty-four Allied nations negotiated a fixed-exchange monetary architecture anchored to gold-convertible U.S. dollars. Although British economist John Maynard Keynes proposed an International Clearing Union backed by a neutral accounting unit (the bancor) to share adjustment burdens between creditor and debtor nations, U.S. Treasury negotiators—holding roughly two-thirds of the world's official gold reserves—prevailed in establishing the International Monetary Fund and dollar-centered parities.'",
    teach:
      "Sustaining a field-appropriate explanatory voice over an extended piece means consistently applying the register, attribution standards, and analytical framing of that discipline. Excerpt A slips into casual narration ('hung out', 'cook up', 'flexed their financial muscle') and unanchored personal preference ('Honestly, ... had a much cooler vision'), eroding historical rigor. Excerpt B upholds historiographical norms: it situates the conference in precise material conditions (wartime devastation, two-thirds of official gold reserves), names institutional proposals accurately ('International Clearing Union', 'bancor', 'dollar-centered parities'), and explains why U.S. proposals prevailed through documented structural leverage rather than breezy editorializing.",
    guided: {
      prompt: "Which combination of features enables Excerpt B to sustain a credible historiographical voice that Excerpt A disrupts?",
      choices: [
        "Exact institutional terms, material context explaining leverage, and analytical detachment free of colloquial asides.",
        "Uniformly elongated periodic sentences, complete omission of individual delegates' names, and exclusive reliance on passive verbs.",
        "Candid first-person commentary judging which delegate held the fairer vision paired with lively conversational metaphors.",
      ],
      correct: 0,
      hint: "Examine how Excerpt B explains the outcome of the Bretton Woods negotiations using documented economic leverage rather than casual value judgments.",
    },
    practice: {
      prompt: "Suppose Excerpt B continues for four more pages, and on page 4 the writer suddenly adds: 'Long story short, when Nixon ended gold convertibility in 1971, the whole system totally fell apart.' Why is this slip especially damaging in a long explanatory work?",
      choices: [
        "Because economic-history guidelines prohibit discussing monetary developments occurring after 1950 inside a paper centered on 1944.",
        "Because abrupt late-draft register drops erode reader confidence in the writer's sustained scholarly control.",
        "Because identifying President Nixon by surname violates objective attribution norms in contemporary economic history.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each field-specific explanatory sentence to the disciplinary convention it exemplifies.",
      pairs: [
        ["'Archival cables from July 1944 indicate competing Treasury priorities.'", "Historical writing: anchors analysis in dated primary records"],
        ["'Trials recorded a 14% drop in turbidity (p < 0.01) across six basins.'", "Natural-science writing: pairs measured effects with statistical rigor"],
        ["'The poem's caesuras fracture its metrical regularity in stanza three.'", "Literary analysis: uses literary present tense and formal craft terms"],
        ["'Under Section 2(b), municipal zoning variance boards must publish findings.'", "Legal/policy writing: cites exact statutory authority and procedural duty"],
      ],
    },
    check: {
      prompt: "A senior writing an ecology explanation on boreal peatlands edits this draft sentence: 'Surprisingly, soggy northern bogs are actually secret climate heroes because they lock up tons of ancient plant carbon!' Which revision aligns the sentence with scientific explanatory conventions?",
      choices: [
        "Surprisingly, northern bogs act as super effective climate protectors because their wet mossy soils trap massive loads of ancient carbon underground.",
        "Northern peat bogs probably might help stabilize Earth's climate somewhat by holding onto huge volumes of decaying plant carbon for many centuries.",
        "Waterlogged boreal peatlands act as major carbon sinks, sequestering millennia of organic matter under acidic, low-oxygen conditions.",
      ],
      correct: 2,
    },
    reteach:
      "Every academic field expects a distinct kind of explanatory voice, yet all formal disciplinary voices share three anchors: verifiable attribution, exact field vocabulary, and consistent register from opening sentence to final page. Notice where voice usually slips—near transitions ('Long story short', 'To wrap up'), inside dramatic turning points ('totally fell apart', 'blew everyone away'), or when summarizing competing views ('had a cooler idea'). Read your draft's topic and closing sentences back-to-back in isolation; any tonal bump stands out immediately when separated from the surrounding content.",
    transfer: {
      setting: "Art-history exhibition catalog",
      prompt: "An exhibition essay explaining sixteenth-century Venetian oil-glazing techniques includes this rough line: 'Titian basically ditched sharp outlines and layered see-through paint coats so his figures looked way more alive.' Which edit sustains museum-scholarship conventions?",
      choices: [
        "Departing from crisp contours, Titian built luminous flesh tones through translucent oil glazes that softened edges and added depth.",
        "Titian honestly tossed aside all the rigid old Renaissance drawing rules by slapping thin see-through glazes over canvas for a livelier vibe.",
        "Titian may perhaps have occasionally layered thin transparent paint coats across portraits, which some museum visitors might consider lifelike.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which continuation of the Bretton Woods briefing sustains the exact historiographical voice and evidentiary discipline established in Excerpt B?",
      choices: [
        "By the late 1960s, the whole dollar-gold arrangement ran into crazy financial trouble because American leaders kept spending way too much cash abroad without worrying about gold reserves.",
        "By the late 1960s, persistent U.S. payments deficits pushed foreign dollar claims past official gold reserves—a structural contradiction Robert Triffin had warned would strain convertibility.",
        "Honestly, economist Robert Triffin totally nailed the prediction years earlier, and by 1971 everyone in global finance realized the fixed-rate dollar system was pretty much doomed for good.",
      ],
      correct: 1,
      rubric: {
        what: "maintaining a consistent, formal, field-appropriate explanatory voice anchored in disciplinary evidence conventions across an extended text",
        notYet: "Drops into conversational phrasing, editorializing adjectives, or exclamation marks that break disciplinary standards.",
        partly: "Maintains formal diction across most sections while slipping into casual transitions or ungrounded evaluative comments at key pivots.",
        yes: "Sustains a disciplined, field-specific explanatory voice consistently from start to finish, grounding every claim in appropriate domain evidence.",
      },
    },
  },

  "ccss.ela.w.11-12.2f": {
    materials: "implications-and-reach rubric, linguistic-anthropology report draft, and conclusion comparison sheet",
    stimulus:
      "Linguistic-Anthropology Report — Endangered Maritime Whistle Languages (Silbo Gomero & Mazatec Registers)\nSummary of Body Sections: Whistle registers transpose spoken-language vowel formants and syllable tone contours into narrow high-frequency acoustic bands capable of crossing deep valleys and open ravines up to three kilometers away; fMRI imaging indicates experienced whistlers process whistle signals in left-hemisphere language networks alongside spoken phonology.\nClosing Draft 1: 'In summary, whistle languages convert spoken vowels and tones into whistles that travel three kilometers across valleys and activate left-hemisphere brain networks. People should definitely learn whistling so these neat traditions never disappear.'\nClosing Draft 2: 'Tracing how whistle registers compress spoken phonology into long-distance acoustic bands does more than catalog rare regional practices: it demonstrates that human language networks encode abstract phonological structure independent of vocal-tract acoustics. At the same time, revitalization evidence from La Gomera—where compulsory school instruction restored everyday comprehension—cannot automatically be projected onto smaller communities lacking institutional curricula or dense outdoor agricultural work. Understanding both the cognitive adaptability of whistle speech and the ecological conditions that sustain it clarifies why preserving endangered communication systems requires documenting living social contexts alongside acoustic recordings.'",
    teach:
      "Closing a complex explanatory account requires articulating two complementary dimensions: what broader significance follows from the explanation, and where the explanation's reach legitimately stops. Closing Draft 1 stalls at a repetitive one-sentence summary followed by a casual advocacy plea ('People should definitely learn...'). Closing Draft 2 delivers genuine explanatory closure: first it elevates the acoustic and fMRI evidence into a broader cognitive implication (language networks process abstract phonology beyond vocal speech), next it sets an honest boundary condition (La Gomera's mandatory school model does not generalize automatically without institutional and ecological supports), and finally it states what that paired insight means for linguistic preservation.",
    guided: {
      prompt: "What dual work does Closing Draft 2 perform that turns the end of the report into an insightful explanatory conclusion?",
      choices: [
        "It introduces a brand-new linguistic fieldwork dataset from a third continent and advocates forcefully for international preservation treaties.",
        "It draws out the broader cognitive implication of the findings while defining where La Gomera's revival model cannot generalize.",
        "It restates the exact fMRI brain-imaging and three-kilometer acoustic range statistics verbatim so readers retain key body figures.",
      ],
      correct: 1,
      hint: "Look at how Draft 2 moves from 'what this reveals about human language networks' to 'where La Gomera's example cannot automatically generalize.'",
    },
    practice: {
      prompt: "Why does Closing Draft 1's second sentence ('People should definitely learn whistling so these neat traditions never disappear') break the explanatory conclusion's alignment with the report?",
      choices: [
        "Because explanatory social-science reports are barred from mentioning language revitalization or future community transmission.",
        "Because linguistic-anthropology conclusions must end with an extended verbatim quotation from a regional community elder.",
        "Because it swaps an analytical statement of evidence-backed implications for an informal personal exhortation.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each concluding sentence type to how effectively it closes an extended Grades 11–12 explanatory report.",
      pairs: [
        ["Connecting acoustic findings to how the brain encodes abstract phonology", "Articulates broader disciplinary significance supported by body evidence"],
        ["Noting why La Gomera's compulsory curriculum may not transfer automatically", "Defines honest boundary conditions on the explanation's reach"],
        ["Restating the body's three measurements after 'In summary'", "Produces a mechanical recap without interpretive lift"],
        ["Urging readers informally to 'definitely learn whistling today'", "Drifts into casual advocacy disconnected from the explanatory frame"],
      ],
    },
    check: {
      prompt: "An explanatory essay details how medieval Islamic hydraulic engineers combined qanat gravity tunnels with water-powered noria wheels to irrigate arid basins. Which concluding sentence best articulates significance while acknowledging scope limits?",
      choices: [
        "Pairing passive qanats with norias shows how pre-industrial systems achieved energy efficiency via topography—though bounded by aquifer recharge and basin slope.",
        "In conclusion, medieval qanats were underground gravity channels and noria wheels lifted river water cleanly, demonstrating that early engineers were remarkably resourceful problem solvers.",
        "Modern dry-region municipalities should therefore dismantle electric groundwater pumping stations immediately and reconstruct medieval qanat networks across every desert metropolitan suburb.",
      ],
      correct: 0,
    },
    reteach:
      "To write an explanatory conclusion that earns its place, pair two questions: 'What bigger pattern does this account illuminate?' and 'Where do the mechanisms I explained stop applying?' Answering only the first can produce grand overclaims; answering neither traps you in a wooden recap of facts the reader just finished reading. Anchor your implication directly in evidence already developed in the body, keep the tone analytical rather than preachy, and state one realistic boundary condition so the reader trusts the precision of your synthesis.",
    transfer: {
      setting: "Materials-science feature closing",
      prompt: "You conclude an explainer on self-healing concrete embedded with dormant limestone-producing bacteria (Bacillus spores) that seal hairline micro-cracks when rainwater enters. Which closing articulates both significance and limits accurately?",
      choices: [
        "In summary, bacterial bio-concrete fills hairline cracks with fresh limestone whenever rain seeps into bridges, proving materials chemistry can design truly extraordinary construction supplies for future cities.",
        "Embedding metabolic repair shifts concrete durability from patching to autonomous crack arrest—yet because spores seal hairline fissures rather than major fractures, it complements rather than replaces steel.",
        "Because dormant Bacillus spores cannot repair catastrophic structural earthquake failures, civil engineers should abandon bio-concrete trials completely and focus exclusively on carbon-fiber suspension spans.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which closing passage best concludes an explanatory analysis of how nineteenth-century telegraph time-balls standardized regional railroad clocks?",
      choices: [
        "To wrap up, coastal telegraph time-balls dropped daily at noon and enabled regional railroads to align departure timetables across distant stations, making passenger travel far safer, more predictable, and easier for everyone across nineteenth-century industrial towns.",
        "Nineteenth-century railroad managers deserve widespread appreciation for pioneering modern standard time zones, and commuters today should genuinely appreciate how seamlessly synchronized smartphone clocks coordinate airline flights and daily schedules.",
        "Pairing coastal time-balls with telegraph relays turned time from local solar noon into a networked industrial coordinate. Still, uniform tables did not erase local habit overnight—rural towns resisted rail time for decades, showing coordination always meets civic friction.",
      ],
      correct: 2,
      rubric: {
        what: "writing an explanatory conclusion that synthesizes broader implications and explicitly defines the account's scope and limits",
        notYet: "Closes with a verbatim fact summary, vague praise, or an abrupt persuasive plea unrelated to the analytical frame.",
        partly: "Articulates a relevant broader implication while leaving scope boundaries implicit or overstating how widely findings generalize.",
        yes: "Synthesizes meaningful disciplinary implications rooted in the body's evidence while clearly delineating where the explanation's reach ends.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.ela.w.11-12.3": {
    materials: "narrative-cohesion storyboard, personal-narrative draft packet, and craft-alignment rubric",
    stimulus:
      "Literary Narrative Draft — Closing Shift at Cedar Cleaners\n(1) At 8:40 p.m., the steam press still hissed like an impatient kettle while my laptop balanced on a stack of unclaimed wool coats beside the register. (2) On screen, the scholarship prompt asked for 'a defining moment of leadership,' and every sentence I typed sounded borrowed from a brochure. (3) Behind the counter, my mother sorted brass safety pins by size without looking up, pausing only to slide a thermos of barley tea beside my mousepad. (4) When Mrs. Delgado knocked five minutes past closing for her daughter's choir blazer, I translated the stain-removal warning into Spanish, tagged the rush order for 6:00 a.m., and locked the deadbolt—then returned to the glowing cursor and deleted the brochure draft, starting instead with the smell of damp wool and starch.",
    teach:
      "Sustaining a purposeful narrative means aligning perspective, concrete detail, pacing, and structural arc so every sentence serves one coherent reader experience rather than piling up random events. In 'Closing Shift at Cedar Cleaners,' four craft decisions pull in the exact same direction: the tightly observed setting (steam press, wool coats, brass pins) anchors physical reality; the contrast between the generic 'brochure' scholarship prompt and the narrator's lived bilingual responsibility creates internal tension; the mother's quiet thermos gesture develops character relationship without sentimental speechifying; and the final shift—deleting the borrowed draft to begin with wool and starch—resolves the tension through earned action rather than a summary lecture.",
    guided: {
      prompt: "What unifies the setting details, character actions, and ending shift in 'Closing Shift at Cedar Cleaners' into one purposeful narrative?",
      choices: [
        "Every paragraph escalates toward a sudden mechanical emergency that forces the narrator to save the family dry-cleaning business from bankruptcy.",
        "The narrative introduces omniscient commentary explaining why college scholarship committees routinely misjudge first-generation applicants.",
        "Every concrete detail—from brochure clichés to Mrs. Delgado's rush blazer—converges on discovering voice in daily stewardship.",
      ],
      correct: 2,
      hint: "Trace the thread connecting the scholarship prompt in sentence 2, the customer interaction in sentence 4, and the decision to delete the brochure draft.",
    },
    practice: {
      prompt: "Suppose a writer revises sentence 3 by deleting the brass safety pins and barley tea and replacing it with: 'My mother was a very hardworking and supportive woman who always encouraged my college dreams.' What craft loss occurs?",
      choices: [
        "An abstract trait label replaces a concrete gesture that lets readers feel the mother's quiet endurance directly.",
        "The edited sentence disrupts narrative consistency by shifting abruptly from first-person perspective into third-person omniscient narration.",
        "The edited sentence compresses the scene's timeline by cutting Mrs. Delgado's late-evening choir blazer from the plot.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative decision in the dry-cleaner draft to the cohesive craft function it fulfills.",
      pairs: [
        ["Laptop balanced on unclaimed wool coats beside a hissing press", "Grounds abstract college ambition inside immediate physical labor"],
        ["Deleting the brochure draft to start with damp wool and starch", "Links the ending action directly back to the opening sensory world"],
        ["Mother sliding barley tea beside the mousepad without looking up", "Reveals quiet solidarity through physical gesture instead of exposition"],
        ["Handling Mrs. Delgado's late bilingual rush order in one crisp sentence", "Enacts practical leadership rather than announcing it abstractly"],
      ],
    },
    check: {
      prompt: "A student expands 'Closing Shift at Cedar Cleaners' by inserting a three-paragraph backstory explaining how her grandfather immigrated in 1979 and listing five other chores she dislikes. How should she evaluate that insertion during revision?",
      choices: [
        "Retain both insertions intact because multi-generational family histories automatically strengthen every personal literary narrative.",
        "Cut or tighten both digressions unless they sharpen the core tension between borrowed rhetoric and lived voice.",
        "Promote the list of five disliked household chores to sentence one so the story launches with sharper immediate conflict.",
      ],
      correct: 1,
    },
    reteach:
      "When a narrative draft starts to drift across disconnected scenes, check its 'Spine of Purpose' in three steps. First, write one plain sentence in the margin naming the shift in awareness, tension, or relationship your story actually tracks. Second, inspect every scene, gesture, and line of dialogue against that spine: does this moment deepen the central tension, reveal a character through concrete behavior, or prepare the ending's turn? Third, tighten pacing where the story drifts into routine summary and expand the single tactile beat where the character's internal shift becomes visible on the surface.",
    transfer: {
      setting: "Literary magazine short-fiction workshop",
      prompt: "A writer drafts a story about an apprentice violin restorer repairing a cracked spruce soundboard before a conservatory recital. Which revision best sustains narrative unity?",
      choices: [
        "Insert a two-page historical overview of seventeenth-century Cremona violin workshops right before the conservatory recital begins so readers absorb background craft lore.",
        "Close the narrative with a standalone reflective paragraph explicitly telling readers that patient craftsmanship remains a timeless virtue across every artistic profession.",
        "Link the apprentice's steady hide-glue clamping, her mentor's silent nod over varnish, and the backstage tuning note into one arc of earned trust.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which brief narrative sequence best sustains unified perspective, purposeful detail, and coherent progression without leaning on abstract summary?",
      choices: [
        "Before debate semifinals, Malik taped frayed cards inside his binder so trembling hands wouldn't scatter citations. Across the table, his former partner tapped the exact cadence he had taught her. Called to speak, Malik set the binder flat and opened from memory.",
        "Malik felt deeply anxious before the county debate semifinals because his former partner had transferred to rival Northside High, which stung like an unfair betrayal. Reminding himself that true composure meant conquering fear, he stepped bravely up to the wooden podium and delivered a triumphant speech.",
        "Regional high-school debate tournaments follow strict elimination brackets with four teams advancing to Saturday semifinals. Malik arrived at 8:00 a.m., ate half a sesame bagel in the student cafeteria, checked the hallway pairing sheet, and eventually defeated Northside in round five.",
      ],
      correct: 0,
      rubric: {
        what: "sustaining a coherent narrative arc through aligned point of view, concrete character action, deliberate pacing, and purposeful sensory detail",
        notYet: "Recounts a loose chronological list of events or relies on abstract emotional labels instead of cohesive scenes and telling details.",
        partly: "Maintains a consistent situation and vivid moments while allowing tangential backstory or telling summary to slacken narrative cohesion.",
        yes: "Holds perspective, sensory details, character gesture, and event progression in tight alignment so every element reinforces the story's core arc.",
      },
    },
  },

  "ccss.ela.w.11-12.3a": {
    materials: "narrative-opening comparison sheet, lighthouse-station drafts, and point-of-view filter cards",
    stimulus:
      "Short-Story Opening Drafts — Automating the Cape Arago Beacon\nOpening A: 'My name is Jonah Reyes and I am the last resident keeper at Cape Arago Lighthouse, which was built in 1866 on a rocky Oregon headland. The Coast Guard announced last March that they were installing automated LED beacons, so I am very sad to leave my job and pack my belongings.'\nOpening B: 'Three weeks before the Coast Guard technician arrived to wire the solar relay, I stopped wiping salt crust off the brass logbook clasp—not out of neglect, though my sister insisted I was sulking, but because the tarnished hinge still answered my thumb with the exact resistance I needed at four in the morning. Down on the jetty, gulls perched along the unpainted warning rail as if the headland already belonged to an empty schedule.'",
    teach:
      "Opening a literary narrative with meaningful stakes means immersing the reader immediately inside a live problem or tension while filtering every detail through a distinct point of view. Opening A stalls in static résumé exposition ('My name is...', 'built in 1866', 'I am very sad'), telling the reader what to feel before anything happens. Opening B launches directly into a charged moment—three weeks before automation—and establishes a subtle, slightly defensive first-person narrator ('not out of neglect, though my sister insisted I was sulking') whose attachment to a salt-crusted brass hinge makes the impending loss of human stewardship palpable without ever saying the word 'sad'.",
    guided: {
      prompt: "How does Opening B establish both meaningful stakes and a compelling narrative point of view more effectively than Opening A?",
      choices: [
        "It enters a live pre-automation countdown, revealing defensive attachment through a tactile habit and his sister's counterpoint.",
        "It delivers verified historical dates and official maritime agency details so readers grasp coastal engineering background immediately.",
        "It adopts an impartial third-person narrator who withholds all character bias until the central conflict surfaces in scene three.",
      ],
      correct: 0,
      hint: "Look closely at the narrator's aside about his sister and what the tarnished brass hinge reveals about how he experiences the looming transition.",
    },
    practice: {
      prompt: "In Opening B, why is the brief parenthetical aside '—not out of neglect, though my sister insisted I was sulking—' a particularly rich Grade 11–12 point-of-view move?",
      choices: [
        "It transfers the story's primary narrative voice away from Jonah Reyes permanently over to his sister.",
        "It hints at subtle self-defensiveness, letting readers measure the narrator's account against an outside lens.",
        "It establishes factually that the lighthouse keeper has abandoned mandatory federal safety maintenance protocols.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each opening technique from Opening B to the reader engagement effect it creates.",
      pairs: [
        ["'Three weeks before the Coast Guard technician arrived'", "Sets an active countdown with immediate situational stakes"],
        ["'stopped wiping salt crust off the brass logbook clasp'", "Anchors emotional resistance in one concrete physical habit"],
        ["'though my sister insisted I was sulking'", "Signals subjective bias and hints at outside perspective"],
        ["'gulls perched ... as if the headland already belonged to an empty schedule'", "Filters landscape observation through the narrator's dread of erasure"],
      ],
    },
    check: {
      prompt: "A writer drafts this opening for a story about a bilingual student interpreting at her father's zoning appeal: 'I am seventeen and speak both Korean and English fluently. Zoning appeals are confusing legal meetings held at City Hall. Today I felt anxious translating for my dad.' Which revision opens with immediate stakes, active point of view, and smooth progression?",
      choices: [
        "City Hall was erected in 1924 with twin marble staircases, and municipal zoning appeal hearings convene at nine o'clock sharp every Tuesday morning.",
        "Serving as an informal family translator carries major civic responsibility for bilingual teenagers whose parents operate independent corner groceries downtown.",
        "When the commissioner repeated 'nonconforming footprint,' I paused half a beat for a softer Korean noun—aware my father watched my shoulders instead of the slides.",
      ],
      correct: 2,
    },
    reteach:
      "When your narrative opening reads like an autobiography form ('My name is...', 'This story takes place in...', 'I felt nervous'), cut the first two or three sentences and find the exact instant when an ordinary routine hits friction. Ask three launch questions: What specific situation is already underway when the curtain rises? Whose eyes and biases filter what we notice first? What physical object or small decision makes the stakes real right now? Let historical background and character biographies surface naturally in fragments once the reader already cares about the scene in motion.",
    transfer: {
      setting: "Creative-nonfiction memoir opening",
      prompt: "You are opening a personal essay about dismantling your late grandfather's backyard amateur radio tower before your family sells his house. Which opening establishes stakes, point of view, and seamless entry into the action?",
      choices: [
        "Lowering the first aluminum mast section took two wrench turns and an unnamed argument; twenty feet up, the antenna still aimed toward stations my grandfather logged in pencil.",
        "My grandfather loved amateur shortwave radio for fifty years after earning his federal license in 1972. Sadly, after he passed away, our family decided to sell his property and dismantle the backyard tower.",
        "Licensed amateur radio operators communicate across oceans using high-frequency ionospheric skip bands, though many suburban municipalities now enforce strict zoning height caps on residential backyard towers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which opening passage sets out a situation's significance, establishes a nuanced point of view, and moves smoothly into unfolding events?",
      choices: [
        "Our high-school symphony orchestra had rehearsed the Shostakovich finale diligently for two months because Saturday's regional adjudication mattered tremendously to our retiring director, Mr. Lindholm, who was stepping down in May.",
        "Two measures before the cello entrance, Elena spotted rosin dust on the spare bow at Devon's empty first-chair stand. Raising her scroll an inch, she wondered whether holding his tempo honored his standard or quietly replaced him.",
        "Elena served as second-chair cellist in her high-school orchestra, sitting just behind senior first-chair cellist Devon until he broke his wrist in October. Elena felt deeply conflicted about leading the section at regionals.",
      ],
      correct: 1,
      rubric: {
        what: "opening a narrative with immediate situational stakes, a sharply established point of view, and smooth progression into unfolding conflict",
        notYet: "Starts with static background exposition, character bios, or abstract emotion labels before situating the reader in an active scene.",
        partly: "Places the reader in an active moment while leaving point-of-view filters or situational stakes only partially defined.",
        yes: "Launches directly into a tension-filled moment filtered through an unmistakable point of view whose details immediately establish what is at stake.",
      },
    },
  },

  "ccss.ela.w.11-12.3b": {
    materials: "dual-thread narrative weave chart, estate-auction draft excerpt, and subtext annotation markers",
    stimulus:
      "Dual-Thread Narrative Draft — The Drydock Ledger\nThread A (Present-Day Estate Auction): '\"Lot fourteen—miscellaneous shop manuals and metal tins,\" the auctioneer called, raising his paddle before my aunt could finish zipping her coat. \"Wait,\" I murmured, though neither of us bid; we had agreed in the driveway that sentimentality would eat the moving deposit.'\nThread B (1978 Shipyard Union Ledger, Interwoven): 'In the water-stained notebook I had rescued from the bottom crate the night before, my grandfather's pencil tally listed forty-two riveters who pooled two dollars apiece for Ray Kowalski's hospital bill—next to an erased column where my grandfather crossed out his own overtime bonus the same Friday.'\nReflection Link: 'Watching the auctioneer knock down the toolbox for thirty-five dollars, I realized my aunt's silence was not detachment; she had inherited his exact habit of counting what cost the least to surrender in public.'",
    teach:
      "Sophisticated narratives rarely run on one flat track of surface action; they weave dialogue, pacing, sensory description, internal reflection, and parallel plotlines so each thread deepens the others. In 'The Drydock Ledger,' the present-day auction dialogue carries sharp subtext ('\"Wait,\" I murmured, though neither of us bid'), exposing the gap between impulse and financial necessity. Intercutting the 1978 ledger thread does not merely supply nostalgia—its erased overtime column mirrors the aunt's restraint decades later. When the closing reflection links both threads, the reader understands her quiet composure in a completely new emotional light.",
    guided: {
      prompt: "How does interweaving Thread B (the 1978 shipyard ledger) with Thread A (the estate auction) deepen characterization in the draft?",
      choices: [
        "It transfers the story's primary viewpoint permanently away from the narrator onto Ray Kowalski so the auction resolves offstage.",
        "It mirrors the grandfather's quiet self-denial in the aunt's auction restraint, turning her silence into inherited character.",
        "It slows the estate auction purely to provide archival economic statistics about maritime shipyard wages in the late 1970s.",
      ],
      correct: 1,
      hint: "Look at how the reflection at the bottom links the grandfather's erased overtime column to the aunt's silence during bidding.",
    },
    practice: {
      prompt: "Why is the subtextual dialogue '\"Wait,\" I murmured, though neither of us bid' more effective than writing '\"I really wish we could buy Grandpa's tools, Aunt Clara, even though we need money for our apartment deposit\"'?",
      choices: [
        "Brief one-word dialogue lines are required in estate-sale fiction because crowded auction rooms drown out longer remarks.",
        "Omitting Aunt Clara's first name prevents readers from confusing present-day relatives with 1978 union riveters.",
        "Sparse speech paired with an unspoken driveway pact surfaces tension between impulse and tight financial limits.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative technique in 'The Drydock Ledger' to the craft role it plays in coordinating multiple threads.",
      pairs: [
        ["'\"Wait,\" I murmured, though neither of us bid'", "Subtextual dialogue revealing conflict without spelling it out"],
        ["Erased overtime column beside the pooled hospital fund", "Parallel historical thread echoing present-day restraint"],
        ["Slowing from brisk auction chatter into a single ledger entry", "Pacing contrast that creates contemplative weight"],
        ["Reinterpreting the aunt's silence through her father's ledger habit", "Earned reflection synthesizing both timelines into insight"],
      ],
    },
    check: {
      prompt: "A student weaving two timelines—a musician rehearsing a cello audition today and her mother packing away sheet music twenty years earlier—notices the two threads feel disconnected. Which revision integrates both plotlines purposefully?",
      choices: [
        "Plant a recurring physical echo—such as penciled fingering notes on the same Bach suite—so the mother's quiet advice resonates with what she gave up.",
        "Separate both eras cleanly by putting the mother's entire conservatory backstory in Part I and the daughter's audition in Part II without shared motifs.",
        "Insert a brief omniscient commentary paragraph between alternating scenes reminding readers directly that mother and daughter share devotion to classical music.",
      ],
      correct: 0,
    },
    reteach:
      "When coordinating dialogue, reflection, and multiple plotlines, treat every secondary thread as a mirror or counterweight to the main scene—never an isolated side quest. Ask two alignment questions before intercutting a second plotline or flashback: First, what exact gesture, object, or unresolved question in the present triggers this parallel thread? Second, when the narrative cuts back to the present, how has the reader's understanding of a character's words or silence changed? If nothing shifts upon returning to the main scene, tighten the parallel thread until the two tracks genuinely talk to each other.",
    transfer: {
      setting: "Dual-perspective historical fiction",
      prompt: "A writer pairs two simultaneous subplots during a 1968 municipal sanitation strike: a high-school editor debating whether to print striker interviews and a depot dispatcher logging uncollected routes across town. Which weaving choice coordinates both threads effectively?",
      choices: [
        "Draft ten uninterrupted pages inside the student newsroom followed by ten separate pages at the sanitation depot with zero overlapping events, locations, or shared deadlines.",
        "Alternate tight scenes toward Friday's press deadline—pairing route cancellations with tense proof-desk dialogue—so civic strain and editorial courage illuminate each other.",
        "Condense the depot dispatcher's entire subplot into an opening historical footnote so the narrative remains anchored exclusively inside the high-school print shop.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short scene best coordinates subtextual dialogue, pacing shift, reflection, and a secondary narrative thread?",
      choices: [
        "\"I am deeply angry that we have to sell our family's apple orchard to developers,\" Devon declared loudly to his father beside the pickup truck. His father sighed and answered, \"I am genuinely heartbroken too because my own grandfather planted these orchard rows back in 1954 and farming has grown difficult.\"",
        "Back in 1954, Devon's great-grandfather purchased twelve acres of valley loam soil and built a weathered cedar equipment shed beside the county gravel road. Sixty years later, commercial land surveyors staked boundary flags along the fence line while Devon drove past the orchard toward high school.",
        "\"Leave the shears in the shed,\" my father said, snapping the tailgate latch hard. While he signed the surveyor's clipboard, I pictured his 30-year frost ledger tacked inside—blue ink counting smudge-pot hours—and understood why he never looked back down the rows.",
      ],
      correct: 2,
      rubric: {
        what: "coordinating dialogue, pacing, description, reflection, and parallel narrative threads so each technique deepens character and meaning",
        notYet: "Uses on-the-nose dialogue or inserts detached backstory subplots that neither alter pacing nor deepen the main scene.",
        partly: "Combines dialogue and reflection effectively in one thread while leaving parallel plotlines loosely linked.",
        yes: "Weaves subtextual dialogue, calibrated pacing, reflection, and parallel narrative threads into a mutually illuminating whole.",
      },
    },
  },

  "ccss.ela.w.11-12.3c": {
    materials: "narrative-sequencing arc map, alpine-station draft scenes, and pacing-compression guide",
    stimulus:
      "Structural Sequence Plan — Alpine Weather-Station Power Failure\nScene 1 (In Medias Res, 11:10 p.m.): The anemometer tower snaps in freezing sleet, dropping battery reserves on the ridge cabin to 14% while the valley repeater goes dead.\nScene 2 (Calibrated Flashback, Three Hours Earlier): A brief, calm dinner conversation in which lead observer Priya jokes about skipping the spare generator fuse check because the storm front looked fifty miles south.\nScene 3 (Expanded Slow-Motion Crisis, 11:25 p.m.): Minute-by-minute crawl across iced roof grating with a headlamp dimming to amber as Priya swaps the blown ceramic fuse by touch.\nScene 4 (Compressed Aftermath, 6:40 a.m.): One spare paragraph of pale dawn light over unbroken snow as the valley radio crackles back on and Priya writes a single line in the maintenance log.",
    teach:
      "Sequencing events in a high-school literary narrative is an engine for controlling tone and emotional payoff, not merely reporting what happened first, second, and third. Look at how the alpine-station plan manipulates chronology and temporal proportion to build dread and understated relief. Launching *in medias res* (Scene 1) establishes instant physical peril before dropping in a brief retrospective flashback (Scene 2) whose casual joke about skipping the fuse check suddenly carries chilling dramatic irony. Scene 3 stretches five real-world minutes across dense tactile detail to heighten tension, while Scene 4 compresses seven overnight hours into one quiet dawn paragraph—letting restraint deliver a sharper emotional resolution than melodramatic celebration.",
    guided: {
      prompt: "Why does placing Scene 2's dinner conversation as a flashback AFTER Scene 1 produce a stronger tonal effect than starting chronologically at dinner?",
      choices: [
        "It conceals Priya's technical title until mid-story so readers approach the ridge cabin like a detective puzzle.",
        "It trims overall manuscript length by letting the writer delete Scene 1's ridge-station power outage entirely.",
        "Opening with the midnight outage charges the earlier casual joke about skipping the fuse check with sharp dramatic irony.",
      ],
      correct: 2,
      hint: "Compare how a reader reacts to 'skipping the spare fuse check' before knowing a storm knocked out the ridge versus immediately after learning the battery is at 14%.",
    },
    practice: {
      prompt: "How does shifting from expanded minute-by-minute detail in Scene 3 to a single compressed dawn paragraph in Scene 4 steer the narrative's closing tone?",
      choices: [
        "Sharp compression releases high-wire tension into quiet, earned sobriety instead of dragging out recovery chores.",
        "Sudden compression signals that the dawn resolution carries less thematic weight than the blown ceramic fuse.",
        "Unequal scene proportions break structural unity because short-story scenes should span matching intervals of clock time.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural sequencing technique to the cumulative tone or reader effect it engineers.",
      pairs: [
        ["Opening in medias res as the anemometer snaps", "Establishes immediate peril and hooks narrative momentum"],
        ["Cutting back to an overconfident dinner remark", "Generates dramatic irony that reframes prior complacency"],
        ["Stretching five iced-roof minutes into tactile beats", "Slows perceived time to intensify suspense"],
        ["Compressing seven overnight hours into one quiet dawn log entry", "Resolves crisis with understated, disciplined emotional resonance"],
      ],
    },
    check: {
      prompt: "A writer drafts a suspenseful story about a courtroom translator spotting a mistranslated date in an affidavit, but opens with three chronological pages of her morning commute, breakfast, and elevator ride before the hearing begins. Which structural edit best steers events toward tension?",
      choices: [
        "Layer richer sensory imagery into her commuter train ride and coffee stop so readers feel close to her routine before the trial starts.",
        "Cut the morning preamble, open as the prosecutor reads the faulty date aloud, and tuck one prep-note memory in as a crisp flashback.",
        "Announce the jury's final verdict in paragraph one and condense the entire courtroom testimony into a single transitional summary line.",
      ],
      correct: 1,
    },
    reteach:
      "Think of narrative sequencing as film editing: you control both ORDER (linear, *in medias res*, flashback, frame narrative) and PROPORTION (expanding five decisive seconds versus summarizing five quiet months). Sketch your scenes on a timeline and mark your intended final tone—ironic unease, quiet relief, bittersweet reconciliation, or moral reckoning. Then ask: Which beat belongs first to set the lens? Which decisive turning point deserves slow-motion expansion? And which transition hours should be compressed into a single crisp bridge so momentum never leaks?",
    transfer: {
      setting: "Investigative profile narrative",
      prompt: "A student profiles a retired acoustic engineer restoring a 1929 theater pipe organ, aiming for a final tone of hushed awe when the first chord sounds. Which event sequence builds toward that deliberate outcome?",
      choices: [
        "Recount every decade of the engineer's technical education in strict chronological order, mention the restored chord briefly mid-article, and finish with the theater's lobby renovation budget.",
        "Begin with the triumphant opening chord in paragraph one, then devote four chronological sections to municipal historic-preservation tax credits and municipal zoning hearings.",
        "Open in the dust-lit loft as the last corroded reed resists tuning, weave brief 1974 closure flashbacks, slow the bellows test beat by beat, and close on one sustained chord.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which sequencing strategy best builds a coherent whole toward a deliberate tone of quiet moral reckoning?",
      choices: [
        "Open holding an unmailed apology letter years later, cut briefly to the silent locker room, slow five seconds as his brother signs the roster, and close stepping forward to speak.",
        "Chronicle every varsity athletic season from freshman through senior year at uniform length, mentioning the uncomfortable locker-room silence briefly alongside postseason game scores and awards.",
        "Open with a thesis paragraph defining adolescent peer pressure, arrange three separate chronological anecdotes from neighboring high schools, and finish with practical guidance for incoming captains.",
      ],
      correct: 0,
      rubric: {
        what: "sequencing narrative events with deliberate chronology and pacing shifts so moments accumulate toward an intentional tone and outcome",
        notYet: "Follows a flat, uncalibrated chronological sequence that gives routine transitions the same space as decisive turning points.",
        partly: "Uses a non-linear opening or pacing shift effectively in one scene while allowing other transitions to stall or rush the climax.",
        yes: "Arranges chronology, flashbacks, expansion, and compression intentionally so every scene compounds toward a cohesive tone and earned outcome.",
      },
    },
  },

  "ccss.ela.w.11-12.3d": {
    materials: "precision-diction revision sheet, decommissioned-cinema scene draft, and telling-detail rubric",
    stimulus:
      "Scene Draft — Clearing the Old Orpheum Cinema\nVersion A: 'The abandoned theater looked really old, dark, and super depressing as we walked inside to clean out the messy seats. Everything felt very sad and dusty, and Mr. Holloway looked terribly heartbroken watching the workers take things away.'\nVersion B: 'Shafts of noon dust slanted across rows of mahogany armrests worn pale where three generations of palms had rested. Along the projection booth shelf, Mr. Holloway lifted a grease-pencil reel cue dated November 1983, thumbing its waxy edge before setting it carefully inside his coat pocket rather than the dumpster bin. Below us, pry bars shrieked against rusted floor bolts as velvet cushions exhaled forty years of cedar and cold salt air.'",
    teach:
      "In Grade 11–12 narrative craft, sensory detail is not decorative wallpaper—every concrete noun, kinetic verb, and loaded object must carry psychological and thematic meaning beyond the scene's surface. Version A crowds its sentences with vague intensifiers and emotional labels ('really old', 'super depressing', 'very sad', 'terribly heartbroken'), asking the reader to accept emotion on faith. Version B removes every single emotion adjective and lets chosen physical evidence do the interpretive work: mahogany armrests worn pale register generations of community presence; Mr. Holloway pocketing a 1983 grease-pencil reel cue reveals silent grief and loyalty; and shrieking pry bars juxtaposed with exhaling velvet dramatize demolition as an almost physical loss.",
    guided: {
      prompt: "In Version B, how do the 'mahogany armrests worn pale' and the 'grease-pencil reel cue dated November 1983' carry meaning beyond literal room description?",
      choices: [
        "They embody decades of local history and Mr. Holloway's quiet devotion without leaning on flat labels like 'heartbroken'.",
        "They document exact architectural salvage dimensions needed for a formal municipal historic-property appraisal report.",
        "They amplify the theater's structural rot to shift a realistic neighborhood closure into gothic suspense.",
      ],
      correct: 0,
      hint: "Ask what each concrete object tells you about the people who sat in those seats and about Mr. Holloway's unspoken feelings.",
    },
    practice: {
      prompt: "Look at the verb choices in Version B ('slanted', 'worn pale', 'thumbing', 'shrieked', 'exhaled'). What happens if a writer swaps them for 'was', 'looked', 'held', 'made loud noises', and 'let out'?",
      choices: [
        "The passage gains journalistic neutrality because plain linking verbs filter out subjective narrator coloring.",
        "The scene loses kinetic immediacy and tonal contrast, flattening physical resistance into static reporting.",
        "The point of view drifts unintentionally from first-person plural observation into detached omniscient narration.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each telling detail from a literary scene to the deeper subtext or character insight it communicates.",
      pairs: [
        ["Armrests worn pale where decades of palms rested", "Evokes accumulated neighborhood ritual and shared memory"],
        ["Thumbing a 1983 grease-pencil cue and pocketing it silently", "Conveys private grief and stewardship without melodrama"],
        ["Pry bars shrieking against rusted bolts", "Audibly registers mechanical violence against rooted history"],
        ["Velvet cushions exhaling cedar and cold salt air", "Transforms stagnant atmosphere into a tactile goodbye"],
      ],
    },
    check: {
      prompt: "A student revises this bland sentence about an anxious chef awaiting a restaurant critic: 'Chef Alvarez stood in the noisy kitchen feeling extremely nervous while waiting for the reviewer's plate to return.' Which revision replaces vague telling with precise, meaning-bearing sensory detail?",
      choices: [
        "Chef Alvarez waited inside the very loud and hectic restaurant kitchen with intense nervousness while the influential newspaper critic finished tasting his signature dish.",
        "Chef Alvarez paced restlessly beside the stainless-steel counter feeling deeply stressed and worried because a lukewarm newspaper review could damage winter bookings.",
        "Over the clatter of copper pans, Chef Alvarez squared a folded linen towel flush with the pass three times until the swinging door bumped open.",
      ],
      correct: 2,
    },
    reteach:
      "When a descriptive paragraph feels either generic ('very sad, messy, dark') or cluttered with purple prose ('crimson tears of twilight wept mournfully'), apply the 'Two-Job Detail Rule.' Every sensory detail you keep should perform two jobs simultaneously: Job 1—anchor the reader in exact sight, sound, touch, smell, or movement; Job 2—reveal character tension, history, or thematic stakes. Circle every adverb-adjective pair ('really old', 'extremely nervous') and replace it with one exact verb plus one physical object that only THIS character in THIS room would notice.",
    transfer: {
      setting: "Literary memoir draft",
      prompt: "You want to convey the quiet strain in a family kitchen during a prolonged factory layoff without using words like 'worried', 'broke', or 'tense'. Which sentence makes precise detail carry the unspoken weight?",
      choices: [
        "My father smoothed a creased utility notice beside untouched soup, then clicked the hallway bulb off as soon as my sister reached the stairs.",
        "Our household felt terribly stressed and financially strained around the dinner table because the assembly-plant layoff dragged across many hard months.",
        "The compact kitchen featured pale yellow cabinets, four matching oak chairs, a refrigerator lined with magnets, and a wall clock ticking over the sink.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which short scene best uses precise verbs, telling physical objects, and sensory restraint to reveal character psychology beyond surface description?",
      choices: [
        "Nadia walked angrily out of the organic-chemistry classroom right after seeing her disappointing midterm grade because she had studied intensely all weekend without taking breaks.",
        "Nadia folded her midterm into sharp quarters until the red tally vanished, then stood at the fountain letting cold water run over chalk-dusted knuckles past a full glass.",
        "The sunlit chemistry hallway smelled faintly of citrus soap and fresh floor wax while narrow gray lockers lined both tiled walls beside the stainless drinking fountain.",
      ],
      correct: 1,
      rubric: {
        what: "selecting precise verbs, telling concrete objects, and restrained sensory details that convey deeper psychological and thematic meaning",
        notYet: "Relies on vague emotional labels ('very sad', 'extremely nervous') or neutral room inventories that carry little interpretive subtext.",
        partly: "Includes vivid sensory words in places while still leaning on explicit emotion adjectives or ornamental phrasing.",
        yes: "Deploys exact verbs and meaning-bearing sensory details so physical surfaces quietly illuminate character, history, and mood.",
      },
    },
  },

  "ccss.ela.w.11-12.3e": {
    materials: "narrative-ending diagnosis cards, botanical-atlas reflective essay closing drafts, and motif-return checklist",
    stimulus:
      "Reflective Essay Closing Drafts — Returning Professor Sato's Botanical Atlas\nContext: Over three summers of cataloguing native ferns, the narrator borrowed Dr. Sato's annotated 1958 field atlas; after Dr. Sato retires and moves away, the narrator brings the volume back to his clearing house.\nEnding A: 'I handed the book to Dr. Sato's daughter and walked back to my car. That afternoon taught me that mentors always live on in our hearts, and we should cherish every lesson we learn before time flies by.'\nEnding B: 'On the porch steps, Dr. Sato's daughter started to pull the sticky notes I had added from the pressed-fern plates, then stopped when she recognized his cramped ink beside my penciled GPS coordinates. \"Keep the index,\" she said, sliding only the loose map foldout back into my hand. Driving down the gravel ridge, I left the foldout open across the passenger seat—its margins still half empty, waiting for transects neither of us had walked yet.'",
    teach:
      "Resolving a narrative with earned reflection means closing in a way that grows organically out of the story's concrete events while allowing its consequences to linger. Ending A flattens three summers of lived mentorship into a greeting-card cliché ('mentors always live on in our hearts... before time flies by'), explaining a tidy moral the reader never asked for. Ending B achieves genuine Grades 11–12 closure: it returns to the physical motif of the annotated atlas—Dr. Sato's cramped ink alongside the narrator's penciled coordinates—uses one restrained gesture (passing back the loose map foldout), and ends on an open, resonant image ('margins still half empty, waiting for transects') that honors continuity without pretending grief or change is neatly tied up.",
    guided: {
      prompt: "Why does Ending B deliver a more earned and resonant narrative conclusion than Ending A?",
      choices: [
        "Ending B introduces an unexpected dispute with Dr. Sato's daughter that opens the narrative into an unresolved second chapter.",
        "Ending B anchors reflection in shared map annotations and closes on an open, resonant image rather than a cliché moral.",
        "Ending B removes reflective closure entirely so the narrative cuts off directly after the borrowed book changes hands.",
      ],
      correct: 1,
      hint: "Compare Ending A's stated moral ('mentors always live on in our hearts') with how Ending B uses the half-empty map margins.",
    },
    practice: {
      prompt: "In Ending B, what thematic consequence does the final detail—'its margins still half empty, waiting for transects neither of us had walked yet'—communicate implicitly?",
      choices: [
        "It implies Dr. Sato abandoned decades of regional fern surveys prematurely due to inconsistent field recordkeeping.",
        "It reports literally how much unused white border paper remained along the edges of a standard 1958 field map.",
        "It suggests true mentorship lives not in static preservation, but in carrying inquiry past where a mentor stopped.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative-ending pitfall or strength to its diagnostic label.",
      pairs: [
        ["'That afternoon taught me we should cherish every mentor.'", "Truism moralizing that flattens lived nuance into cliché"],
        ["'I handed over the book, started the engine, and drove home.'", "Abrupt cutoff with zero reflective resonance"],
        ["Ink annotations beside penciled GPS coordinates on a shared map", "Returning physical motif that embodies change and continuity"],
        ["Open foldout with half-empty margins awaiting unwalked transects", "Earned closing image that leaves meaningful consequence alive"],
      ],
    },
    check: {
      prompt: "A writer finishes a story about forgiving a childhood friend after a years-long silence following a neighborhood flood. Which closing sentence reflects authentically on what was experienced without slipping into an unearned slogan?",
      choices: [
        "Walking the rebuilt levee, we skipped recounting three silent years; we only stepped around the same backed-up drain, matching stride without checking pace.",
        "That rainy afternoon taught me that loyal childhood friendships can weather literally any hardship whenever both people open their hearts and communicate honestly.",
        "We shook hands politely beside the rebuilt river levee, glanced down at our wristwatches, and walked separately back toward our parked cars before supper.",
      ],
      correct: 0,
    },
    reteach:
      "Check the last paragraph of your narrative for the 'Fable Trap'—any sentence beginning with 'That day I learned...', 'In the end I realized...', or 'This experience taught me that everyone should...'. Delete that summarizing slogan and look back at your own opening scene instead. Pick one physical object, habit, or sensory motif from earlier in the piece (a brass hinge, a stained apron, an annotated field map) and let the narrator interact with it one last time in a subtly altered way. Trust your reader to feel the reflection inside that changed gesture.",
    transfer: {
      setting: "College application personal essay",
      prompt: "A student ends a personal narrative about restoring her grandmother's bilingual recipe cards after a kitchen fire. Which conclusion follows naturally from the narrative and leaves lasting reflective weight?",
      choices: [
        "Overall, restoring those damaged recipe cards taught me that family heritage is priceless and patient determination always triumphs whenever unexpected setbacks strike home.",
        "Three charred cards never gave back their spice ratios, so I penciled trial weights in brackets—accepting that keeping a kitchen alive means letting the handwriting change.",
        "Once all forty index cards had been typed cleanly into a waterproof kitchen binder and shelved beside the pantry spices, our family resumed hosting regular Sunday dinners.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which closing passage resolves a narrative about leaving a small coastal town for college with earned, concrete reflection?",
      choices: [
        "As the morning ferry pulled away from the timber dock, I finally realized that growing up means spreading your wings boldly while always cherishing where your coastal roots belong.",
        "I boarded the 7:15 commuter ferry carrying two canvas suitcases, bought black coffee at the lower snack counter, and stood by the glass watching the mainland terminal come into sight.",
        "From the upper deck, the cannery roof merged with the gray breakwater until only the red channel buoy blinked on schedule—a marker I had never needed inside the harbor, now read from open water.",
      ],
      correct: 2,
      rubric: {
        what: "concluding a narrative with reflection that grows organically out of lived events and sustains meaningful consequence without cliché",
        notYet: "Cuts off abruptly after the final action or tags on a generalized moral slogan detached from the story's concrete scenes.",
        partly: "Connects back to the story's central tension while still spelling out part of the theme explicitly instead of letting imagery resonate.",
        yes: "Resolves the narrative with an earned, restrained closing image or gesture that deepens the meaning of what was experienced.",
      },
    },
  },

  // =========================================================================
  // REVISION, PUBLISHING & ROUTINE WRITING (3 skills)
  // =========================================================================

  "ccss.ela.w.11-12.4": {
    materials: "purpose-audience-task alignment grid, three urban-forestry draft excerpts, and register-audit cards",
    stimulus:
      "Three Drafts Derived from the Same Urban-Forestry Soil Study\nBrief 1 (City Budget Committee Grant Memo — 1 page): Decision-makers need lifecycle cost per surviving sapling and storm-drainage savings to vote on FY27 funds.\nBrief 2 (Undergraduate Ecology Symposium Abstract — 250 words): Peer scientists expect methodology, soil-compaction metrics (bulk density in g/cm³), statistical significance, and limitations.\nBrief 3 (Neighborhood Civic Handout — 1 side): Residents need clear watering schedules, curb-strip root protection tips, and whom to call if a sapling tilts.\nMismatched Draft Excerpt Written for Brief 1 (City Budget Committee): 'Compacted urban clay soils exhibit mean bulk densities exceeding 1.65 g/cm³ (p < 0.004), restricting fine-root hydraulic conductivity across thirty-eight sampled street pits. Please remember to water your curb tree with five gallons every Thursday evening during dry spells!'",
    teach:
      "Producing coherent extended writing means ensuring three gears—development (what details you choose), organization (how you sequence them), and style (voice, vocabulary, and formatting)—all answer the exact same task, purpose, and audience. Look at why the mismatched draft excerpt fails Brief 1 (City Budget Committee): sentence 1 borrows the specialized biophysics register of Brief 2 (symposium peers), while sentence 2 jumps abruptly into the direct-address care instructions meant for Brief 3 (homeowners), leaving council members without the cost-per-sapling or drainage-savings figures they actually need to vote.",
    guided: {
      prompt: "Why does the mismatched excerpt fail to align with Brief 1 (the City Budget Committee grant memo)?",
      choices: [
        "It reports inaccurate soil-compaction figures that directly contradict the methodology cited in the ecology symposium abstract.",
        "It is far too compact for a one-page council budget memo and requires an opening anecdote about shaded neighborhood parks.",
        "It splices soil-physics jargon with homeowner watering tips while omitting the sapling survival and drainage-cost figures needed.",
      ],
      correct: 2,
      hint: "Compare what Brief 1 says the budget committee needs to vote on against the content and voice in the mismatched excerpt.",
    },
    practice: {
      prompt: "Which revised opening aligns development, organization, and style squarely with Brief 1 (the City Budget Committee grant memo)?",
      choices: [
        "Structural-soil trenches add $420 per tree upfront yet raise five-year survival from 54% to 89%—saving $118,000 in replanting and retaining 1.4M gallons of runoff.",
        "Elevated clay compaction across thirty-eight randomized municipal street pits significantly depressed fine-root hydraulic conductivity (p < 0.004), extending prior arboricultural models of urban stress.",
        "Neighbors love cool, shady sidewalks! By pouring five slow gallons of water every Thursday evening and protecting tender trunk bark, every household helps new saplings flourish all summer.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each writing decision to the specific brief (Budget Memo, Ecology Abstract, or Neighborhood Handout) it aligns with best.",
      pairs: [
        ["Lead with cost-per-surviving-tree and FY27 storm-runoff savings", "City Budget Committee Grant Memo"],
        ["State sample size (n = 38), bulk density (g/cm³), and p-value", "Undergraduate Ecology Symposium Abstract"],
        ["Use bulleted weekly watering steps and municipal hotline number", "Neighborhood Civic Handout"],
        ["Organize with executive summary headline before cost-benefit table", "Decision-oriented municipal funding brief"],
      ],
    },
    check: {
      prompt: "A senior drafts a 12-page capstone report on local transit equity whose introduction sounds like a newspaper op-ed, whose middle sections read like raw statistical output tables without explanation, and whose conclusion switches into personal diary reflection. What overarching revision addresses CCSS W.11-12.4?",
      choices: [
        "Trim the manuscript down to three pages by removing all regression output tables so the lively op-ed commentary carries the entire argument.",
        "Lock one unified brief—task, purpose, and reader—then recalibrate evidence, transitions, and voice across every section to match.",
        "Insert bold section banners reading 'Op-Ed', 'Data Tables', and 'Personal Reflection' so readers anticipate the abrupt genre shifts cleanly.",
      ],
      correct: 1,
    },
    reteach:
      "Before revising a long multi-section manuscript, fill out a three-line Alignment Contract at the top of page 1: (1) Who is reading this and what decision or understanding do they need? (2) What kind of evidence convinces THAT reader? (3) What organization and voice match THAT venue? Then audit each section against all three lines. Whenever a paragraph imports jargon from the wrong field, slips into a friendlier or stiffer voice than the brief warrants, or buries the key decision criteria under background trivia, realign it immediately to the contract.",
    transfer: {
      setting: "Workplace technical proposal",
      prompt: "An engineering intern must rewrite a dense firmware error log into a briefing for non-technical hospital clinic directors deciding whether to approve a weekend software patch. Which alignment plan fits task, purpose, and audience?",
      choices: [
        "Attach the complete raw hexadecimal crash stack traces verbatim on page 1 so clinic administrators recognize genuine engineering transparency and rigor.",
        "Draft an upbeat promotional announcement celebrating the engineering team's reliability while keeping Sunday maintenance downtime windows off the front page.",
        "Lead with scheduling impact, explain the recurring bug plainly, detail the two-hour Sunday window and backup check-in plan, and keep tone crisp.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which excerpt aligns development, organization, and style cleanly with Brief 3 (the Neighborhood Civic Handout on curb-strip trees)?",
      choices: [
        "Care for Your Street Tree: Pour five gallons slowly each week from May to September, keep mowers and salt off bark, and call Forestry at 555-0148 if stakes tilt.",
        "Property occupants should observe that elevated clay bulk density (>1.65 g/cm³) restricts rhizosphere oxygen diffusion, necessitating measured supplemental irrigation calibrated to weekly evapotranspiration rates.",
        "Under FY27 municipal capital budget line 408-B, per-unit curb-strip sapling replacement liabilities drop 35 percentage points when adjacent parcel stewards maintain baseline summer soil moisture.",
      ],
      correct: 0,
      rubric: {
        what: "aligning content development, structural organization, and stylistic register cohesively to a specific task, purpose, and audience",
        notYet: "Mixes mismatched registers, omits decision-relevant details for the intended audience, or uses one default essay structure regardless of brief.",
        partly: "Matches tone appropriately to the audience while leaving either evidence depth or section structure imperfectly tailored to the task.",
        yes: "Calibrates development, organization, formatting, and voice seamlessly so every element of an extended work answers the exact same brief.",
      },
    },
  },

  "ccss.ela.w.11-12.6": {
    materials: "digital version-control changelog template, broadband-latency web report draft, and peer-feedback response sheet",
    stimulus:
      "Living Digital Civic Report — County Broadband Latency Dashboard & Policy Brief (v1.2)\nPublished Claim in v1.2 (March 10): 'Four eastern census tracts average download speeds under 25 Mbps, qualifying the entire eastern corridor for emergency state fiber grants.'\nNew Ongoing Inputs (March 24):\n- Peer Reviewer Note (Economics Teacher): 'Your latency chart lacks alt text and data-source URLs, and two tracts rely on only 7 voluntary speed tests—too small to represent the whole corridor.'\n- Newly Released FCC Fabric Dataset (March 22): Shows 2 of the 4 tracts received fixed-wireless upgrades averaging 68 Mbps, while 2 southern valley tracts remain at 14 Mbps with high packet loss.",
    teach:
      "Publishing writing in digital environments makes texts living, verifiable documents rather than frozen paper handouts—which brings new editorial duties when peer feedback or fresh data arrives. Quietly deleting old claims without notice undermines reader trust, yet ignoring the March 22 FCC dataset leaves published policy claims inaccurate. Keeping a digital brief responsive requires four coordinated updates: revise the core claim and corridor map to reflect the newly verified 14 Mbps southern valley tracts, qualify the small-sample speed-test limitation raised in peer review, embed live source links plus descriptive alt text on charts for accessibility, and append a transparent version changelog noting what changed and why.",
    guided: {
      prompt: "Using the March 24 peer note and newly released FCC dataset, which update workflow keeps the digital brief accurate, transparent, and accessible?",
      choices: [
        "Revise claims and charts for the upgraded eastern vs. 14 Mbps valley tracts, add sample caveats, FCC links, alt text, and a dated v1.3 log.",
        "Keep v1.2 frozen intact so returning readers preserve the March 10 draft, adding one casual footnote mentioning newer FCC records might vary.",
        "Quietly replace the eastern-corridor summary with southern-valley figures while leaving the original March 10 date, citations, and chart untouched.",
      ],
      correct: 0,
      hint: "Think about what readers, collaborators, and accessibility users need when a published web report changes in response to new evidence.",
    },
    practice: {
      prompt: "Why is adding a concise, dated revision note (changelog) important when revising a published collaborative digital report after new evidence emerges?",
      choices: [
        "Because digital publication standards prohibit editing or deleting outdated claims once an online brief goes live.",
        "Because visible version notes show returning readers and policymakers which claims shifted due to verified new evidence.",
        "Because a dated revision log removes the obligation to recalculate dependent tables or update embedded charts in the text.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each digital-publishing practice to the specific collaborative or evidentiary problem it resolves.",
      pairs: [
        ["Adding dated v1.3 revision notes summarizing shifted claims", "Preserves accountability when published findings evolve"],
        ["Replacing raw claims with hyperlinked FCC dataset tables", "Enables online readers to verify primary evidence directly"],
        ["Adding descriptive alt text and clear table headers to updated charts", "Maintains digital accessibility for screen-reader users"],
        ["Resolving comment threads after recalculating small-sample caveats", "Documents how peer feedback concretely strengthened the draft"],
      ],
    },
    check: {
      prompt: "In a shared cloud workspace, two co-authors leave conflicting comments on a digital climate-budget brief: Reviewer A cites a new state revenue forecast showing 12% lower grant funds, while Reviewer B argues the introduction feels too technical. How should the lead editor coordinate updates cleanly?",
      choices: [
        "Adopt Reviewer B's introductory wording edits exclusively because recalculating state budget figures across three linked charts slows publication.",
        "Mark both collaborative comment threads resolved immediately without modifying the live copy so the workspace stays tidy before distribution.",
        "Open a tracked version, recalculate affected budget models with fresh forecast links, clarify the intro, and tag both reviewers to verify.",
      ],
      correct: 2,
    },
    reteach:
      "Treat digital publication as an iterative feedback loop rather than a one-way upload button. Whenever new evidence, counterarguments, or peer critiques arrive on a live document or shared wiki, run a four-step update protocol: (1) Audit ripple effects—check every chart, headline, and conclusion affected by the new facts, not just one sentence; (2) Upgrade digital affordances—verify live source hyperlinks, semantic headings, and chart alt text; (3) Log the delta—record a short, dated update note explaining what changed; and (4) Close the loop with collaborators so shared authorship remains coherent.",
    transfer: {
      setting: "Student journalism live explainer",
      prompt: "A high-school news site publishes an online FAQ about new state graduation requirements. Two days later, the state education board clarifies an exemption for career-technical capstone pathways. Which digital update response follows best practices?",
      choices: [
        "Update the affected FAQ entries and table, hyperlink the official board memo, and add a top 'Updated [Date]' note explaining the CTE exemption.",
        "Unpublish the entire graduation FAQ webpage immediately and leave an empty placeholder link live until the end of the spring semester.",
        "Leave the original FAQ entries unchanged on the main website and post a brief standalone clarification exclusively on an unrelated social account.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which published update note and revision summary best demonstrates responsible, responsive digital authorship for the v1.3 broadband brief?",
      choices: [
        "Fixed several minor typographical errors and swapped out a few outdated county figures after reading helpful peer comments on our shared draft. The rest of the policy analysis remains roughly the same as our original March 10 publication.",
        "Updated March 25 (v1.3): Added March 22 FCC data (68 Mbps eastern upgrades vs. 14 Mbps southern valley), noted voluntary sample-size caveats, linked source CSVs, and added Figure 2 alt text.",
        "Editor's Note: Several readers notified us that newer federal broadband records were released this week, so visitors should verify current census-tract download figures directly on the FCC portal before citing this March 10 brief.",
      ],
      correct: 1,
      rubric: {
        what: "using digital publishing workflows—version notes, live source links, collaborative feedback resolution, and accessible formatting—to update writing responsibly as new evidence emerges",
        notYet: "Leaves published digital claims static after new evidence arrives or edits text silently without updating charts, links, or version notes.",
        partly: "Revises core text for new data or feedback while omitting ripple-effect updates to graphics, source links, accessibility labels, or revision logs.",
        yes: "Updates claims, visuals, citations, and accessibility attributes cohesively in response to ongoing feedback and documents revisions transparently.",
      },
    },
  },

  "ccss.ela.w.11-12.10": {
    materials: "multi-course writing workflow matrix, senior-year assignment calendar, and stage-allocation planning cards",
    stimulus:
      "Senior-Year Multi-Course Writing Log — Three Active Assignments\nTask 1 (AP U.S. History, Extended 6-Week Frame): 2,500-word historiographical paper comparing New Deal conservation corps archives across three states, requiring primary-source synthesis, peer workshop, and Chicago footnotes.\nTask 2 (English Seminar, Single-Period Synthesis Frame): 500-word analytical response comparing rhetorical strategies in two provided essays, completed in one class session.\nTask 3 (Biology Lab Course, Recurring Weekly Frame): 400-word Discussion & Error-Analysis memo submitted every Thursday interpreting that week's enzyme-kinetics dataset.",
    teach:
      "Maintaining a sustained writing practice across high-school and college coursework means adapting your writing process—not abandoning quality—as time frames and disciplinary demands shift. A six-week historiographical paper (Task 1) demands staged milestones: archival scoping, annotated bibliography, reverse-outline restructuring, peer critique, and citation verification. A single-period English seminar response (Task 2) compresses planning into a crisp five-minute thesis-and-evidence skeleton, focused analytical drafting, and a deliberate final pass checking claim alignment and embedded quotes. Weekly biology memos (Task 3) thrive on a reusable disciplinary checklist—hypothesis check, quantitative anomaly interpretation, and experimental-error bounds—so routine writing stays rigorous without reinventing structure each week.",
    guided: {
      prompt: "How should a student calibrate her writing workflow across Task 1 (6-week history paper) and Task 2 (single-period English synthesis) so both meet high-school disciplinary rigor?",
      choices: [
        "Apply the exact same six-stage archival research and peer-workshop outline to both tasks, even if the single-period synthesis remains half finished.",
        "Stage Task 1 across multi-week source synthesis, reverse outlining, and citations, while streamlining Task 2 into a brief sketch, draft, and quote check.",
        "Omit planning notes and revision passes across both assignments so uninterrupted drafting starts right away regardless of course genre or length.",
      ],
      correct: 1,
      hint: "Look at which writing stages expand during a 6-week archive project versus which compact routines protect quality in a single-period session.",
    },
    practice: {
      prompt: "What makes maintaining a recurring weekly template especially valuable for Task 3 (the weekly Biology Discussion & Error-Analysis memo)?",
      choices: [
        "It lets the writer carry over prior weeks' numerical error bounds verbatim rather than recalculating fresh enzyme-kinetics anomalies.",
        "It replaces scientific quantitative interpretation with familiar narrative transitions borrowed directly from senior English essays.",
        "It stabilizes recurring sections—data summary, mechanism, error bounds—freeing focus for interpreting each new dataset.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing workflow strategy to the assignment timeframe and disciplinary context where it serves best.",
      pairs: [
        ["Staged archival note matrix, reverse outline, and Chicago footnote audit", "Extended 6-week historical research paper"],
        ["Brief 3-point claim/evidence map followed by targeted quotation-check pass", "Single-period literary/rhetorical synthesis response"],
        ["Reusable claim–data–anomaly–limitation checklist applied weekly", "Recurring laboratory discussion memos"],
        ["Cross-course reflection log tracking recurring revision habits", "Sustaining transferable craft growth across all senior classes"],
      ],
    },
    check: {
      prompt: "A senior treats her 6-week capstone policy paper like a single-period response—drafting all 2,500 words the night before submission—and treats her single-period seminar prompt like a miniature research project by spending half the period writing an ornate background introduction. What core self-regulation skill needs adjustment?",
      choices: [
        "Calibrating planning, drafting, and revision proportions realistically to each task's timeframe and discipline.",
        "Eliminating pre-writing outlines altogether across both brief and extended assignments to keep word output high.",
        "Applying one uniform five-paragraph template across history, biology, and literature regardless of prompt scope.",
      ],
      correct: 0,
    },
    reteach:
      "Skilled writers do not rely on one fixed routine for every prompt; they run a flexible 'Timeframe × Discipline' matrix before typing word one. Ask two setup questions whenever a new assignment lands: (1) What is the real timeframe—one sitting, one week, or six weeks—and how should I budget planning, drafting, and revision proportionally? (2) What counts as strong work in THIS discipline—primary-source corroboration in history, quantitative error bounds in biology, or textual close reading in English? Logging one recurring habit to strengthen each month turns routine school writing into deliberate craft mastery.",
    transfer: {
      setting: "Dual-enrollment syllabus planning",
      prompt: "Starting a dual-enrollment semester with weekly sociology reading responses, two midterm case analyses, and one semester-long research paper, which semester-wide routine sustains steady writing quality?",
      choices: [
        "Defer work on the semester paper until week fourteen while treating weekly sociology responses as quick unrevised chapter plot summaries.",
        "Pace the semester paper with weekly milestones, run a crisp claim-evidence routine for weekly responses, and tailor revision to each genre.",
        "Draft every sociology reflection, midterm case brief, and final research paper in one casual journal register so task switching stays effortless.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which student workflow plan best demonstrates mature adaptation of writing routines across both shorter and extended discipline-specific demands?",
      choices: [
        "Draft every course assignment in a single continuous sitting without outlining, accept automated spell-check edits once, and reuse identical paragraph formats across laboratory and seminar courses.",
        "Devote equal weekly research hours to compiling a twenty-source scholarly bibliography for a 400-word Thursday lab memo and a six-week historiographical research paper.",
        "Apply a weekly error-analysis checklist to lab memos, run a compact claim-quote-proofread cycle for single-period syntheses, and schedule dated milestones for extended research.",
      ],
      correct: 2,
      rubric: {
        what: "adapting planning, drafting, source-verification, and revision routines purposefully across extended and shorter discipline-specific writing tasks",
        notYet: "Uses one uncalibrated habit—either last-minute single-pass drafting or misallocated planning—regardless of timeframe or subject conventions.",
        partly: "Adjusts effort for major papers while treating shorter or recurring disciplinary writing tasks hastily without structured revision.",
        yes: "Calibrates planning, drafting, discipline criteria, and revision milestones consistently across short, recurring, and extended writing assignments.",
      },
    },
  },

  // =========================================================================
  // RESEARCH & TEXTUAL EVIDENCE (4 skills)
  // =========================================================================

  "ccss.ela.w.11-12.7.adaptive-inquiry": {
    materials: "inquiry-scope calibration ladder, research-log progression packet, and source-triangulation matrix",
    stimulus:
      "Senior Thesis Research Log — Iterative Question Refinement\nIteration 1 (Week 1 — Too Broad): 'How has automation changed work in America?'\nDiscovery 1: Initial searches return over 90,000 books and federal studies spanning two centuries and dozens of industries—impossible to synthesize responsibly in a 10-page paper.\nIteration 2 (Week 2 — Too Narrow): 'How did robotic palletizers installed in 2021 affect night-shift turnover at one bottling plant in Mercer County?'\nDiscovery 2: The plant is privately held and publishes no internal turnover records; only one local newspaper ribbon-cutting article exists.\nIteration 3 (Week 3 — Calibrated): 'How have automated warehouse-picking systems introduced between 2016 and 2024 reshaped entry-level job tasks, injury rates, and upskilling pathways across Midwest regional logistics hubs?'",
    teach:
      "Sustained inquiry is rarely a straight line from fixed topic to final draft; skilled researchers continuously narrow or broaden their question as real sources reveal what is answerable and significant. Iteration 1 ('How has automation changed work?') collapses under its own scope, inviting shallow generalizations. Iteration 2 over-corrects into a dead end: a single private plant without public records cannot sustain multi-source synthesis. Iteration 3 demonstrates adaptive inquiry: by zooming out from one undocumented factory to Midwest regional logistics hubs across a bounded eight-year window, the writer unlocks rich, triangulable evidence—OSHA injury logs, Bureau of Labor Statistics occupational series, union training agreements, and logistics industry studies—while keeping the inquiry sharply focused.",
    guided: {
      prompt: "Why did the researcher need to broaden Iteration 2 into Iteration 3 rather than either reverting to Iteration 1 or inventing estimates for the Mercer County plant?",
      choices: [
        "Because multi-state regional studies automatically carry greater scholarly prestige than single-county labor case studies.",
        "Because federal Bureau of Labor Statistics surveys exclude private logistics warehouses and regional bottling plants entirely.",
        "Because Iteration 2 lacked verifiable multi-source records while Iteration 1 was too vast; Iteration 3 matches scope to data.",
      ],
      correct: 2,
      hint: "Evaluate each iteration against two criteria: Is the scope manageable for a 10-page synthesis, and does reliable multi-source evidence actually exist?",
    },
    practice: {
      prompt: "As the writer researches Iteration 3, she discovers that OSHA records show musculoskeletal injury rates fell in some automated hubs while repetitive-motion shoulder injuries rose in high-throughput fulfillment centers. How should adaptive inquiry respond to this conflicting evidence?",
      choices: [
        "Refine the sub-question to examine which task designs and pace quotas separate safer hubs from higher-injury ones, synthesizing both datasets.",
        "Drop the fulfillment-center shoulder-injury series from the bibliography so the thesis keeps a cleaner, one-sided claim about warehouse safety.",
        "Abandon the entire logistics automation inquiry halfway through the semester and pivot to an unrelated healthcare research prompt.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research-log obstacle to the most effective scope-calibration adjustment.",
      pairs: [
        ["Search yields 90,000 sweeping books across two centuries", "Narrow by sector, geographic region, and bounded time window"],
        ["Single private facility has zero accessible public records", "Broaden one tier to a comparable regional cohort with public filings"],
        ["Authoritative datasets diverge across two sub-industries", "Split the inquiry to compare the mechanism driving that divergence"],
        ["All three gathered sources echo the same corporate press release", "Triangulate with independent government data, peer studies, and worker testimony"],
      ],
    },
    check: {
      prompt: "A student starts a capstone inquiry with: 'Why are cities experiencing housing affordability problems?' After initial library searches, which revised research question demonstrates sharp adaptive scoping ready for multi-source synthesis?",
      choices: [
        "By how many dollars did monthly rent increase last Tuesday inside one privately managed apartment complex along Maple Avenue?",
        "How have post-2018 accessory dwelling unit (ADU) permitting reforms shaped backyard housing supply and rents in Pacific Northwest cities?",
        "What is the complete global economic history of urban shelter policy from classical Rome through twenty-first-century megacities?",
      ],
      correct: 1,
    },
    reteach:
      "Treat your research question as a camera lens with a zoom ring: turn it in when the frame holds too much noise, and turn it back out one notch when the frame goes completely dark. Run a 'Three-Source Viability Check' in week one of any inquiry: before locking your question, verify that you can locate at least three distinct, authoritative perspectives—such as public statistical series, peer-reviewed scholarship, and primary institutional or community records. If sources contradict your hunch, resist cherry-picking; let the contradiction sharpen your question into something genuinely worth answering.",
    transfer: {
      setting: "Environmental capstone scoping",
      prompt: "A student initially asks: 'How does plastic pollution harm oceans?' After finding vast textbooks, she zooms to 'How many microplastic fibers washed onto Cove Beach last Tuesday?'—which has zero baseline studies. Which calibrated third iteration enables rigorous synthesis?",
      choices: [
        "Why does marine plastic pollution remain one of the gravest ecological challenges confronting coastal communities and global fisheries today?",
        "Which single household laundry detergent brand shed the highest synthetic fiber count onto Cove Beach during Tuesday morning's incoming tide?",
        "How well do Great Lakes wastewater tertiary-filtration retrofits (2015–2024) cut synthetic textile microfiber loads in nearshore sediments?",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which research-process description best demonstrates adaptive inquiry and multi-source synthesis across an extended Grades 11–12 project?",
      choices: [
        "Start with a working question, narrow broad scope to a bounded sector, widen slightly if records vanish, refine sub-questions when datasets conflict, and synthesize sources.",
        "Freeze a sweeping thesis statement on day one, filter database queries strictly for articles endorsing that thesis, omit conflicting agency logs, and summarize each source separately.",
        "Bookmark forty unvetted web articles on a broad theme, pick the narrowest personal blog anecdote available, and submit the draft under the original broad title.",
      ],
      correct: 0,
      rubric: {
        what: "narrowing or broadening a research inquiry dynamically in response to available evidence and synthesizing multiple authoritative sources",
        notYet: "Keeps an unmanageably broad question or hits an evidentiary dead end without adjusting scope or reconciling conflicting sources.",
        partly: "Narrows an initial topic to a workable scale while treating contradictory evidence superficially or relying on one source type.",
        yes: "Calibrates inquiry scope iteratively to verifiable evidence, incorporates complicating findings transparently, and synthesizes varied authoritative sources.",
      },
    },
  },

  "ccss.ela.w.11-12.9": {
    materials: "analytical-voice weaving guide, cooperative-housing seminar draft, and quotation-integration checklist",
    stimulus:
      "Seminar Draft Excerpts — Analyzing 1920s Cooperative Housing Charters\nPrimary Source (1927 Amalgamated Dwellings Tenant Charter): 'No member may resell a share above its original par subscription; equity remains anchored in collective maintenance rather than speculative gain.'\nSecondary Source (Historian M. Alvarez, 2021): 'Limited-equity clauses stabilized working-class tenure across the Depression precisely because they decoupled shelter from short-term real-estate resale windfalls.'\nStudent Paragraph A (Quote-Dumping): 'Cooperative housing was important in the 1920s. \"No member may resell a share above its original par subscription; equity remains anchored in collective maintenance rather than speculative gain\" (Charter 4). Also, historian M. Alvarez says, \"Limited-equity clauses stabilized working-class tenure across the Depression precisely because they decoupled shelter from short-term real-estate resale windfalls\" (Alvarez 112). This shows cooperative charters were helpful.'\nStudent Paragraph B (Sustained Analysis): 'Unlike market-rate mortgages that left wage earners vulnerable to foreclosure during the 1930s, early New York garment-worker cooperatives engineered stability directly into their bylaws. By capping share resales at \"original par subscription\" so equity funded \"collective maintenance rather than speculative gain\" (Charter 4), organizers intentionally traded individual resale windfalls for durable affordability—a structural choice that historian M. Alvarez credits with anchoring working-class tenure throughout the Depression (112).'",
    teach:
      "Drawing evidence from demanding literary or informational texts does not mean letting long block quotes speak in your place—your own line of analysis must stay in the driver's seat from topic sentence to closing link. Paragraph A illustrates 'quote-dumping': two full, unanchored quotations sit between two vague framing sentences ('was important', 'were helpful'), leaving the student's argument nearly invisible. Paragraph B sustains analytical command: it opens with an interpretive contrast ('Unlike market-rate mortgages...'), embeds only the exact high-leverage phrases from the 1927 charter seamlessly inside its own syntax, unpacks the trade-off those words enact, and synthesizes Alvarez's scholarship as corroborating evidence rather than a crutch.",
    guided: {
      prompt: "What specific textual-integration move keeps the writer's own analytical voice dominant in Paragraph B compared with Paragraph A?",
      choices: [
        "It leads with an interpretive claim, weaves short charter phrases into its own syntax, and paraphrases Alvarez with attribution.",
        "It drops parenthetical page numbers from both sources so analytical prose flows cleanly without visual punctuation breaks.",
        "It pastes longer verbatim passages from the 1927 charter so seminar readers can inspect every legal bylaw independently.",
      ],
      correct: 0,
      hint: "Compare how much of Paragraph A is pasted full-sentence quotation versus how Paragraph B embeds select phrases inside its own analytical reasoning.",
    },
    practice: {
      prompt: "Why does Paragraph B paraphrase Alvarez's scholarly conclusion ('credits with anchoring working-class tenure') while directly quoting 'original par subscription' and 'collective maintenance rather than speculative gain' from the 1927 charter?",
      choices: [
        "Because university style rules forbid paraphrasing primary legal documents and prohibit directly quoting secondary historians.",
        "Because the charter's exact phrasing IS primary textual evidence, whereas Alvarez's broader argument synthesizes cleanly in paraphrase.",
        "Because Alvarez's academic prose uses nested clauses too complex to splice grammatically into a student essay sentence.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each evidence-integration move to its effect on analytical visibility in a source-based essay.",
      pairs: [
        ["Embedding 3–5 exact primary-text words inside your own analytical clause", "Preserves textual specificity while keeping your syntax in control"],
        ["Dropping two standalone full-sentence quotes with 'This shows...' after", "Cedes control of the paragraph to sources and dilutes analysis"],
        ["Paraphrasing a historian's argument with accurate citation to corroborate a point", "Synthesizes scholarship cleanly without bloating quotation length"],
        ["Explaining the trade-off implied by a quoted bylaw phrase immediately afterward", "Demonstrates original interpretation rather than mere summary"],
      ],
    },
    check: {
      prompt: "A writer analyzing Mary Shelley's *Frankenstein* drafts: 'Victor rejects responsibility for his creation. \"I had desired it with an ardour that far exceeded moderation; but now that I had finished, the beauty of the dream vanished, and breathless horror and disgust filled my heart\" (Shelley 42). This quote shows Victor felt disgusted.' Which revision sustains genuine textual analysis?",
      choices: [
        "Mary Shelley explicitly tells readers that Victor's \"breathless horror and disgust\" replaced his bright dream, clearly demonstrating that Victor felt deeply upset and immediately regretted creating the monster.",
        "\"I had desired it with an ardour that far exceeded moderation,\" Victor confesses in the lab (Shelley 42). Immediately afterward, \"the beauty of the dream vanished\" (42), so he runs out into the night.",
        "Victor's snap from \"ardour that far exceeded moderation\" to \"breathless horror and disgust\" (Shelley 42) exposes ambition valuing abstract triumph over duty—once the \"dream\" lives, he flees.",
      ],
      correct: 2,
    },
    reteach:
      "Run the 'Highlighter Ratio Test' on any research or literary-analysis body paragraph. Highlight direct quotations in yellow and your own analytical sentences in blue. If more than roughly a third of the paragraph turns yellow—or if a quotation stands alone as its own unintroduced sentence followed by 'This quote proves...'—reclaim the wheel. Trim full-sentence quotes down to the four to eight irreplaceable words carrying distinctive diction or legal phrasing, splice them grammatically into your own claim sentence, paraphrase background facts cleanly with attribution, and devote at least two sentences to unpacking HOW that evidence supports your claim.",
    transfer: {
      setting: "Political science research essay",
      prompt: "In a paper examining municipal participatory-budgeting charters alongside an urban-governance study, which sentence integrates textual evidence while keeping the student's analysis clearly visible?",
      choices: [
        "By mandating \"open neighborhood plenary audits\" before spending (Charter 19), Porto Alegre made assemblies binding fiscal gatekeepers—a feature R. Patel links to sustained low-income turnout (84).",
        "Porto Alegre adopted participatory budgeting in the 1990s. \"Open neighborhood plenary audits must occur before capital disbursement\" (Charter 19). R. Patel writes, \"Low-income turnout remained high across cycles\" (84).",
        "Municipal participatory budgeting operates as a very democratic reform because residents attend neighborhood budget audits regularly and sociologist R. Patel agrees that voter turnout stayed consistently high.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which analytical paragraph best draws evidence from a demanding informational text while keeping the writer's own argument clearly in command?",
      choices: [
        "Urbanist Jane Jacobs strongly criticized mid-century top-down urban renewal. \"Cities have the capability of providing something for everybody, only because, and only when, they are created by everybody\" (Jacobs 238). This famous quote shows she valued diverse communities.",
        "Jacobs's claim that cities serve all \"only because, and only when, they are created by everybody\" (238) critiques urban renewal on epistemic grounds: top-down planners lack the street-level knowledge generated by mixed-use daily life.",
        "Jane Jacobs published an influential 1961 book criticizing elevated downtown expressways and sterile concrete plazas because busy neighborhood sidewalks keep residential streets safer and livelier for shopkeepers, pedestrians, and families.",
      ],
      correct: 1,
      rubric: {
        what: "drawing accurate, well-selected textual evidence from demanding literary or informational sources while keeping original analysis visibly in command",
        notYet: "Pastes standalone quotations with minimal framing ('this quote shows') or summarizes sources broadly without analyzing specific textual details.",
        partly: "Integrates accurate citations and paraphrases while letting quoted material carry too much explanatory weight or leaving analytical links brief.",
        yes: "Weaves concise embedded quotations and accurately attributed paraphrases into sustained, original analysis driven by the writer's own interpretive claim.",
      },
    },
  },

  "ccss.ela.w.11-12.9a": {
    materials: "literary-period comparative matrix, paired Modernist synthetic excerpts, and formal-choice analysis cards",
    stimulus:
      "Paired Early-Twentieth-Century Modernist Synthetic Excerpts — Shared Concern: Industrial Urban Time & Alienation\nExcerpt A (Stream-of-Consciousness Prose, 1924): 'Eight-fifteen—the elevated iron groaned above Mercer Street, slicing the sky into soot-edged strips; she gripped her transfer slip as though letting go meant dissolving into the identical gray coats pressing toward the turnstiles, yet inside her skull the orchard wall from seven summers ago still held warm brick light no factory whistle could divide.'\nExcerpt B (Spare Imagist Harbor Lyric, 1926): 'Three iron cranes / hinge across wet slate sky— / a whistle cuts the fog / in measured quarters; / no gull answers.'",
    teach:
      "Applying Grades 11–12 literature reading standards when writing about a literary period means building a comparative argument about HOW two works from the same era deploy distinct formal strategies to confront a shared cultural tension—not writing two separate book reports stitched together with 'both'. Both 1920s Modernist excerpts register mechanized urban time fragmenting human experience, yet they answer it through sharply contrasting architectures. Excerpt A uses rushing, associative interior prose—fusing clock time ('Eight-fifteen', 'factory whistle') with involuntary pastoral memory ('warm brick light')—to locate quiet psychological resistance inside subjective consciousness. Excerpt B strips away human interiority altogether, using stark line breaks, metallic visual compression, and an unanswered whistle ('no gull answers') to portray industrial cadence as coldly absorbing the natural landscape.",
    guided: {
      prompt: "Which comparative thesis best develops an argument about how Excerpt A and Excerpt B approach the shared Modernist concern of mechanized time differently?",
      choices: [
        "Both Excerpt A and Excerpt B come from the 1920s and feature iron machinery and shrill whistles, showing that early Modernist writers disliked loud cities.",
        "While both 1920s excerpts register mechanized time fracturing perception, Excerpt A counters with interior memory whereas Excerpt B strips subjective refuge via austere compression.",
        "Excerpt A is an extended stream-of-consciousness passage about commuting along Mercer Street while Excerpt B is a compact five-line lyric set beside harbor cranes.",
      ],
      correct: 1,
      hint: "Look for a thesis that connects the shared historical concern to the specific CONTRAST in literary form and thematic implication.",
    },
    practice: {
      prompt: "In a comparative essay on these two works, why is organizing body paragraphs around shared analytical lenses (e.g., 'Syntactic Pace & Clock Time', 'Nature vs. Machinery') stronger than writing all about Excerpt A in half one and all about Excerpt B in half two?",
      choices: [
        "Because college literary-criticism standards strictly prohibit mentioning two primary texts across separate body paragraphs.",
        "Because alternating lens-based sections automatically require half as many textual citations as block-by-block summaries.",
        "Because shared analytical lenses keep both texts in direct craft dialogue rather than drifting into parallel summaries.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each formal choice across the two Modernist excerpts to the comparative claim it substantiates.",
      pairs: [
        ["Long, unbroken associative sentence bridging train commute to warm orchard brick", "Excerpt A preserves private psychological duration against clock time"],
        ["Five sparse lines ending in the blunt isolation of 'no gull answers'", "Excerpt B strips away interiority to stage stark environmental silence"],
        ["Shared motif of an industrial whistle slicing sky or fog", "Establishes the common Modernist tension linking both 1920s texts"],
        ["Contrasting interior stream with impersonal objective image", "Demonstrates how one period generates opposing aesthetic responses"],
      ],
    },
    check: {
      prompt: "A student compares two nineteenth-century American Romantic texts on wilderness—one celebrating sublime solitude in transcendentalist prose and the other exposing haunted moral dread in gothic allegory. Which analytical sentence accurately links form to period tension?",
      choices: [
        "Whereas transcendentalist prose uses expansive catalogues to fuse observer and nature into renewal, gothic allegory turns shadowed symbols inward to question whether wilderness magnifies hidden guilt.",
        "Both nineteenth-century American Romantic writers vividly depicted ancient New England forests and storm-swept rivers, although one favored optimistic essays while the other composed eerie allegorical tales.",
        "The transcendentalist essayist felt hopeful about solitude in the 1840s wilderness, while the gothic novelist wrote darker fiction because his ancestral family held a troubled Puritan legacy.",
      ],
      correct: 0,
    },
    reteach:
      "To move a literary-period essay beyond 'Text A and Text B both explore theme X,' build a two-row comparison matrix before drafting. In Row 1, name the exact shared historical or thematic concern anchoring the period (e.g., mechanized urban time in Modernism, individual conscience vs. social conformity in Romanticism). In Row 2, place the two works' contrasting FORMAL mechanics side by side—syntax, imagery, narrative distance, meter, or closure—and ask: 'What different judgment or emotional stance does each author's craft produce on that shared question?' That divergence IS your thesis.",
    transfer: {
      setting: "AP Literature comparative essay",
      prompt: "Comparing two Harlem Renaissance poems that both engage jazz performance and urban migration, which topic sentence drives comparative literary analysis rather than surface summary?",
      choices: [
        "Both Harlem Renaissance poets weave vibrant brass instruments, midnight club lights, and bustling avenue imagery throughout their stanzas to celebrate urban African American artistry in the 1920s.",
        "While both draw on 1920s jazz idioms, Poem 1 uses syncopated refrains to enact collective endurance on Lenox Avenue, whereas Poem 2 breaks blues lines with halting caesuras to expose private exhaustion.",
        "Poem 1 employs brisk rhyming couplets set inside an energetic Harlem jazz ballroom, and in contrast Poem 2 unfolds quietly along a rain-slicked uptown street corner late at night.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which analytical paragraph most convincingly develops a comparative argument about Excerpt A and Excerpt B using specific literary craft evidence?",
      choices: [
        "Excerpt A describes a commuter riding the elevated iron train above Mercer Street at eight-fifteen while holding her paper transfer slip and remembering a warm orchard wall from seven summers earlier. Excerpt B is much shorter and depicts three iron harbor cranes hinging across a wet slate sky while a distant fog whistle sounds with no gull answering.",
        "Both 1920s Modernist texts suggest that spreading urban machinery damaged peaceful natural scenery during the early twentieth century. Excerpt A employs numerous vivid descriptive phrases and long clauses to convey sadness, whereas Excerpt B relies on very few stark nouns and brief lines to express a remarkably similar mood of modern disappointment.",
        "Both 1920s excerpts show mechanized time slicing perception—commuter 'Eight-fifteen' and fog 'in measured quarters.' Yet their forms diverge sharply on human agency: Excerpt A's unbroken associative syntax preserves private 'warm brick light' beyond the factory whistle, whereas Excerpt B's sparse imagist lines erase interiority, ending on 'no gull answers.'",
      ],
      correct: 2,
      rubric: {
        what: "writing a comparative literary argument explaining how works from the same period employ distinct craft and formal choices to treat a shared concern",
        notYet: "Summarizes two period texts separately or notes superficial topic similarities without analyzing how differing formal choices shape meaning.",
        partly: "Identifies a genuine thematic contrast between two period texts while offering limited close analysis of syntax, imagery, or structural craft.",
        yes: "Develops a nuanced comparative thesis analyzing how specific formal and stylistic choices across period texts produce distinct interpretive stances on a shared concern.",
      },
    },
  },

  "ccss.ela.w.11-12.9b": {
    materials: "rhetorical-reasoning audit sheet, seminal civic-address synthetic excerpt, and warrant-evaluation rubric",
    stimulus:
      "Synthetic Nineteenth-Century Civic Address Excerpt — On Equal Standing Before Municipal Law (1854)\n\"Gentlemen of the Assembly: You ask by what charter citizens excluded from this chamber claim a voice in the taxes levied upon their workshops. I answer not with custom, which too often merely consecrates the convenience of the powerful, but with the first premise engraved in your own founding preamble—that legitimate revenue rests upon representation. If that principle binds only those whose property already commands seats on this floor, then your preamble is not a covenant of law; it is a private ledger dressed in constitutional language. Extend the franchise not as charity bestowed from above, but as consistency required to rescue your own statute book from self-contradiction.\"",
    teach:
      "Writing about a consequential literary-nonfiction text at Grades 11–12 means critiquing HOW the author builds and justifies an argument—examining premises, constitutional warrants, rhetorical appeals, diction, and unspoken assumptions—rather than merely summarizing the speech or stating whether you agree. Look at the 1854 assembly address: the speaker rejects 'custom' as an invalid authority ('consecrates the convenience of the powerful') and strategically turns the Assembly's OWN foundational premise ('revenue rests upon representation') back upon the legislators. By reframing franchise expansion from 'charity' to legal 'consistency'—and contrasting a 'covenant of law' against a 'private ledger'—the speaker shifts the burden of proof onto opponents, while implicitly assuming the Assembly holds its founding preamble as binding moral authority.",
    guided: {
      prompt: "Which analytical claim best evaluates the central reasoning strategy used by the speaker in the 1854 assembly address?",
      choices: [
        "The speaker persuades legislators chiefly by evoking emotional sympathy for struggling artisans and detailing burdensome municipal tax assessments.",
        "The speaker rejects constitutional governance altogether and urges assembly delegates to dismantle municipal revenue collection permanently.",
        "The speaker turns the Assembly's own founding premise of representation back on lawmakers, framing inclusion as legal consistency rather than charity.",
      ],
      correct: 2,
      hint: "Notice how the speaker leverages 'your own founding preamble' and contrasts 'charity' with 'consistency' to trap the Assembly in its own principles.",
    },
    practice: {
      prompt: "What rhetorical effect does the stark metaphor pair—'not a covenant of law; it is a private ledger dressed in constitutional language'—achieve inside the speaker's logical case?",
      choices: [
        "It strips selective taxation of civic authority by equating exclusionary statutes with self-serving bookkeeping in legal garb.",
        "It diverts the address from constitutional principle into a technical bookkeeping dispute over how municipal clerks log workshop assessments.",
        "It tempers the speaker's rebuke so assemblymen feel assured that traditional municipal customs remain fundamentally honorable.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each analytical observation about the 1854 civic address to the exact rhetorical or logical element it evaluates.",
      pairs: [
        ["Dismissing 'custom' as 'the convenience of the powerful'", "Refutes tradition-based precedent as circular authority"],
        ["Citing 'your own founding preamble' on taxation and representation", "Establishes shared constitutional premise (common ground)"],
        ["Reframing franchise expansion from 'charity' to 'consistency'", "Redefines the moral burden of proof via logos and ethos"],
        ["Relying on legislators' investment in constitutional coherence", "Identifies an underlying assumption governing the speech's audience strategy"],
      ],
    },
    check: {
      prompt: "A student critiquing an influential nineteenth-century civic essay writes: 'The author makes a really inspiring and powerful argument for equal rights, and I completely agree with her because fairness is always right.' What revision turns this personal reaction into a rigorous Grade 11–12 nonfiction critique?",
      choices: [
        "Expand the endorsement with stronger admiring adjectives celebrating the essayist's courage and paraphrase each section chronologically from opening to close.",
        "Analyze the specific warrants, concessions, and rhetorical turns binding skeptical readers—and weigh where her reasoning excels or leaves assumptions open.",
        "Set aside the essay's rhetorical structure completely and compose an independent opinion piece advocating for contemporary municipal voting reforms.",
      ],
      correct: 1,
    },
    reteach:
      "When analyzing a seminal nonfiction text—a founding document, Supreme Court dissent, or landmark civic speech—step outside the role of cheering spectator or debater and step into the role of structural engineer. Ask four diagnostic questions: (1) What foundational premise or shared authority does the writer anchor their case upon? (2) What counter-premise or prevailing custom do they dismantle first? (3) How do diction, antithesis, and metaphor reinforce—not replace—their logical warrant? (4) What unspoken assumption about the audience's values or institutions must hold for this argument to persuade?",
    transfer: {
      setting: "Constitutional rhetoric seminar",
      prompt: "Analyzing a landmark Supreme Court dissent that argues against wartime speech restrictions by invoking 'the marketplace of ideas' and criticizing fear-driven precedent, which analytical sentence best critiques its reasoning?",
      choices: [
        "The dissenting justice writes with stirring moral passion about free speech and firmly rejects the majority ruling, crafting a famous opinion high-school seminars still study today.",
        "The dissent paraphrases the First Amendment text accurately and settles conclusively that wartime national-security claims can never justify limiting printed political pamphlets.",
        "Framing dissent as an epistemic safeguard aligns constitutional text with democratic survival—yet the 'marketplace' image implicitly assumes equal public access for minority voices.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which critique paragraph most effectively evaluates how the 1854 civic address justifies its position, examining both its rhetorical power and its underlying premise?",
      choices: [
        "Rather than asking for charity, the 1854 speaker turns the Assembly's own preamble warrant against exclusion. Reducing selective taxation to 'a private ledger dressed in constitutional language' exposes self-contradiction—a forceful legal move that nonetheless presumes lawmakers prize coherence over entrenched faction.",
        "In the 1854 municipal assembly address, the speaker strongly argues that excluded workshop owners deserve voting representation whenever city officials levy taxes on their businesses. He points directly to the founding preamble and calls unfair statutes a private ledger, creating a remarkably inspiring and persuasive plea.",
        "This nineteenth-century municipal address examines workshop taxation and voting eligibility before an elected civic chamber in 1854. First the speaker challenges inherited custom, next he cites the city's founding preamble on representation, and finally he asks assembled delegates to extend the local voting franchise.",
      ],
      correct: 0,
      rubric: {
        what: "constructing a rigorous analytical critique of how a consequential nonfiction text justifies its position through premises, warrants, rhetoric, and assumptions",
        notYet: "Summarizes the nonfiction text's topic or states personal agreement/disagreement without analyzing its logical structure or rhetorical justification.",
        partly: "Identifies rhetorical appeals or central claims accurately while leaving underlying warrants, counter-premises, or assumptions unexamined.",
        yes: "Evaluates the text's foundational premises, logical warrants, figurative framing, and audience assumptions with analytical rigor and precision.",
      },
    },
  },
};
