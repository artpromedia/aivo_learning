import type { SkillGraph } from "../types.js";

/**
 * DRAFT. Provenance: ai_drafted. Reviewer: null.
 * New banded skills use the universe’s grade-9/11 placement.
 * Writing can be typed, dictated, composed with AAC, or produced through
 * a scribe following the learner’s choices. Annotations, sign and selected
 * explanation cards are valid for reasoning; no speech, handwriting or
 * speed proxy substitutes for the composition/analysis being assessed.
 * Private or simulated publishing tasks do not require public posting.
 */
export const k12w2Writing9To12: SkillGraph = {
  id: "k12w2-writing-9-12",
  title: "Writing: K12-2 Wave 2, grades 9–12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/writing.json; ai_drafted, reviewer null",
  framework: "CCSS-ELA",
  subject: "ela",
  gradeBand: "9",
  skills: [
    {
      "id": "ccss-ela.L.9-10.2",
      "title": "Proofread a complete passage",
      "description": "I can make the written details of a passage accurate enough for its reader to follow.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.2"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-2"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.2a",
        "ccss-ela.L.9-10.2b",
        "ccss-ela.L.9-10.2c"
      ],
      "evidenceStatements": [
        "Edit a draft with errors in capitalization, clause punctuation, and spelling, marking a correction and a reason for each type without altering the intended information."
      ]
    },
    // Graph-local entry point: The attested ccss-ela.L.9-10.1 and K–8 writing graph contain the sentence/clause foundations; they cannot be graph prerequisites here.
    {
      "id": "ccss-ela.L.9-10.2a",
      "title": "Join complete thoughts without a comma splice",
      "description": "I can connect two complete thoughts with punctuation that makes their relationship clear.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.2a"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-2a"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Given pairs of independent clauses, join each with a semicolon and retain both complete thoughts; distinguish the result from a comma splice.",
        "Revise a clause pair using a supplied conjunctive adverb, placing the semicolon before the connector and the needed comma after it."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Recognizing an independent clause is taught by ccss-ela.L.9-10.1 in ccss-ela-9-12 and by the K–8 writing graph. Semicolon mastery is not a prerequisite for introducing a list with a colon.
    {
      "id": "ccss-ela.L.9-10.2b",
      "title": "Prepare a reader for a list or quotation",
      "description": "I can make an opening statement lead into the details that complete its point.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.2b"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-2b"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With a complete introductory clause and a following list or quotation, place a colon at the boundary and preserve the intended meaning.",
        "Choose between a correctly introduced list and one that puts a colon between a verb and its object; revise the latter into a complete lead-in."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Spelling and reference-use foundations are in K–8 writing and reading graphs; assistive typing does not replace the learner’s choice of spelling.
    {
      "id": "ccss-ela.L.9-10.2c",
      "title": "Check a draft for spelling traps",
      "description": "I can catch a spelling choice that changes or obscures what my sentence means.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.2c"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-2c"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "In a short draft containing a homophone error and an unfamiliar academic word, select the context-fitting spelling and verify the unfamiliar form in a supplied reference.",
        "Proofread a revised paragraph and correct its planted spelling errors while retaining deliberately quoted language unchanged."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.L.9-10.3",
      "title": "Match language choices to their setting",
      "description": "I can change how a message sounds while keeping its meaning suited to the situation.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.3"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-3"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.3a"
      ],
      "evidenceStatements": [
        "Adapt the same information for two specified audiences and identify a vocabulary or sentence choice that helps each audience understand it.",
        "Given a written or accessible recorded passage, connect a stylistic choice to its meaning in that context and distinguish the choice from an actual factual disagreement."
      ]
    },
    {
      "id": "ccss-ela.L.9-10.3a",
      "title": "Apply a supplied publication style",
      "description": "I can bring a piece of writing into line with the rules its intended outlet uses.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.3a"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-9-10-3a"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.2"
      ],
      "evidenceStatements": [
        "Using a brief discipline-appropriate style guide, revise a draft’s citation presentation, headings, and selected punctuation; link each change to the supplied rule rather than assuming one universal style."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.10",
      "title": "Develop a flexible writing routine",
      "description": "I can return to writing for different purposes and give longer pieces room to develop.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.10"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-10"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.4",
        "ccss-ela.W.9-10.5"
      ],
      "evidenceStatements": [
        "Assemble dated examples of a short response and a piece developed through several sessions for different audiences or disciplines; identify a deliberate change in approach and retain planning or revision evidence. Work is untimed and sessions are adjusted to the learner."
      ]
    },
    // Graph-local entry point: The attested ccss-ela.W.9-10.1 and ccss-writing.9.W.1 provide claim/evidence foundations outside this expansion graph; neither fully teaches this organization requirement.
    {
      "id": "ccss-ela.W.9-10.1a",
      "title": "Give a reader a map of the disagreement",
      "description": "I can make my position and the competing position clear before guiding a reader through my reasons.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.1a"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-1a"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Arrange a claim, an opposing claim, reasons, and evidence cards into a defensible argument plan; revise an opening so the two positions cannot be confused."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.W.9-10.1b",
      "title": "Test both sides against evidence",
      "description": "I can strengthen my argument by taking a competing case seriously.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.1b"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-1b"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1a"
      ],
      "evidenceStatements": [
        "With a disputed issue, a stated audience, and a source packet, draft or assemble a paragraph that supports both a claim and a counterclaim with relevant evidence, identifies a strength and limitation of each, and answers a likely concern at a level suited to the audience’s background knowledge."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.1c",
      "title": "Make an argument’s connections visible",
      "description": "I can help a reader see whether my next point adds support, raises an objection, or answers one.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.1c"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-1c"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1b"
      ],
      "evidenceStatements": [
        "Revise boundaries between argument sections with different connectors or sentence constructions, accurately signaling a support, contrast, and rebuttal relationship rather than inserting interchangeable transition words."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.1d",
      "title": "Keep an argument measured",
      "description": "I can make a case without allowing loaded wording to stand in for support.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.1d"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-1d"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1b",
        "ccss-ela.L.9-10.3"
      ],
      "evidenceStatements": [
        "Edit a polemical paragraph for a specified disciplinary audience, replace unsupported personal judgments with evidence-linked claims, and maintain the supplied formal conventions without erasing a warranted position."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.1e",
      "title": "End an argument with a warranted judgment",
      "description": "I can close my argument with what the evidence allows a reader to conclude.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.1e"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-1e"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1c"
      ],
      "evidenceStatements": [
        "Construct a closing paragraph that follows the argument’s established reasons, answers its main question, and avoids a new unsupported claim or a mere verbatim repeat of the opening."
      ]
    },
    // Graph-local entry point: Basic informative composition is in ccss-ela.W.9-10.2 and the K–8 writing graph, outside this expansion.
    {
      "id": "ccss-ela.W.9-10.2a",
      "title": "Build a navigable explanation",
      "description": "I can arrange a difficult topic so a reader can see what belongs together and what differs.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2a"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2a"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Organize a supplied topic and detail set into an opening and connected sections, using headings or an explanatory graphic where it clarifies a specific relationship; identify and remove an irrelevant decorative element."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.W.9-10.2b",
      "title": "Choose enough detail for the reader",
      "description": "I can fill a reader’s knowledge gaps with details that serve my explanation.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2b"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2b"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2a"
      ],
      "evidenceStatements": [
        "For a specified novice audience and source packet, develop a section with a relevant fact, extended definition, and concrete example or quotation, explaining why each is needed and omitting an interesting but unrelated detail."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.2c",
      "title": "Carry an explanation across sections",
      "description": "I can show how a new section grows out of the idea before it.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2c"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2c"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2b"
      ],
      "evidenceStatements": [
        "Revise three section boundaries so the wording accurately signals a comparison, a cause, or a qualification in the given explanation; use more than one transition pattern."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.2d",
      "title": "Name technical ideas precisely",
      "description": "I can replace loose wording with the terms that make my explanation exact.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2d"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2d"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2b"
      ],
      "evidenceStatements": [
        "Using a supplied subject glossary, replace ambiguous phrases in an explanatory passage with accurate terms, define a term the intended reader needs, and retain the original factual relationships."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.2e",
      "title": "Keep explanation distinct from personal reaction",
      "description": "I can present a topic in a consistent voice that lets the information carry the point.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2e"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2e"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2c",
        "ccss-ela.L.9-10.3"
      ],
      "evidenceStatements": [
        "Edit an explanatory section for a stated discipline, correcting informal shifts and unsupported evaluative language while keeping evidence-based qualifications and the field’s supplied conventions."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.2f",
      "title": "Show why an explanation matters",
      "description": "I can finish an explanation by showing what a reader can now understand or do.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.2f"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-2f"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2c",
        "ccss-ela.W.9-10.2d"
      ],
      "evidenceStatements": [
        "Write or assemble a conclusion that draws an implication from the preceding explanation and traces that implication to information already established in the text."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.3",
      "title": "Bring a narrative together",
      "description": "I can shape a complete story whose scenes, details, and ending work toward the same experience.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3a",
        "ccss-ela.W.9-10.3b",
        "ccss-ela.W.9-10.3c",
        "ccss-ela.W.9-10.3d",
        "ccss-ela.W.9-10.3e"
      ],
      "evidenceStatements": [
        "Produce a real or imagined narrative with an intelligible viewpoint, connected events, purposeful scene details, and an earned ending; annotate one revision that improves how these parts work together."
      ]
    },
    // Graph-local entry point: Narrative event sequencing and viewpoint foundations are in k12w1-writing-k-8; this marks the local start of the HS narrative strand.
    {
      "id": "ccss-ela.W.9-10.3a",
      "title": "Open a story around a clear situation",
      "description": "I can bring a reader into a story with enough clues to follow whose experience is unfolding.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3a"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3a"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Create an opening scene that establishes a problem or observation, identifies a narrator or focal character, and moves into the next event without an unexplained shift in time or viewpoint."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.W.9-10.3b",
      "title": "Develop a scene through narrative choices",
      "description": "I can make a scene reveal more by deciding what characters do, notice, and exchange.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3b"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3b"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3a"
      ],
      "evidenceStatements": [
        "Revise a flat scene with purposeful dialogue or an accessible equivalent, description, and reflection; indicate how those choices reveal character or alter the reader’s sense of elapsed story time."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.3c",
      "title": "Arrange events so the reader can follow",
      "description": "I can move between story moments without losing the thread of what happened.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3c"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3c"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3b"
      ],
      "evidenceStatements": [
        "Compose a sequence that includes a purposeful shift such as a flashback, mark the time relationship, and connect its information to a later event so the sequence remains coherent."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.3d",
      "title": "Choose details a reader can picture",
      "description": "I can make an important moment vivid by choosing details that fit that moment.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3d"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3d"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3b"
      ],
      "evidenceStatements": [
        "Replace vague description in a scene with specific observable or sensory details and precise verbs, retaining only details that help establish its setting, character, or action; no particular sensory access is required."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.3e",
      "title": "Let a story’s ending grow from its events",
      "description": "I can end a story in a way that shows what its experience has changed.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.3e"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-3e"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3c"
      ],
      "evidenceStatements": [
        "Compose an ending linked to the earlier problem or observation and include a reflection supported by preceding events rather than introducing an unrelated solution."
      ]
    },
    // Graph-local entry point: This revision strand assumes a draft and K–8 composition foundations in other graphs, without requiring mastery of every HS genre before revision.
    {
      "id": "ccss-ela.W.9-10.4",
      "title": "Check a draft against its job",
      "description": "I can decide whether a piece gives its intended reader what the task requires.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.4"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-4"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Given a writing brief and draft, identify an audience need, a gap in development, and an organizational or stylistic mismatch; revise the draft to address the mismatches while retaining its purpose."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.W.9-10.5",
      "title": "Choose the revision that matters most",
      "description": "I can make a useful plan for improving a draft and try a different approach when needed.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.5"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-5"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.4",
        "ccss-ela.L.9-10.2"
      ],
      "evidenceStatements": [
        "Use a purpose/audience brief to prioritize two changes, revise or rewrite the affected section, then edit sentence-level errors; show before/after evidence that the changes address the chosen need."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.6",
      "title": "Make a digital explanation easier to navigate",
      "description": "I can use digital links and layout to help readers move through my work.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.6"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-6"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.5"
      ],
      "evidenceStatements": [
        "In a private practice workspace, create a document with useful headings, descriptive links, and a relevant visual or accessible text alternative; check navigation and display, then complete a private or simulated publishing action that makes the intended version available to a designated practice reader.",
        "Revise the document when a supplied detail changes, update the practice publication, and verify that the reader can reach the corrected version through its intended link."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.7.sustained",
      "title": "Keep a longer inquiry focused",
      "description": "I can reshape a research question as new sources reveal what I still need to know.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.7"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-7"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.8"
      ],
      "evidenceStatements": [
        "Across a staged research task with at least three sources, begin with a learner-generated question, narrow or broaden it in response to evidence, and record the reason for the change.",
        "Assemble findings from the sources into a connected answer that identifies agreement, a difference, and a remaining question, retaining source links for each claim."
      ]
    },
    // Graph-local entry point: Basic source selection, paraphrasing, and research are in K–8 writing and ccss-ela.W.9-10.7 outside this graph; sources are supplied and verified before later item use.
    {
      "id": "ccss-ela.W.9-10.8",
      "title": "Find and credit useful information",
      "description": "I can locate trustworthy material for my question and make its contribution traceable.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.8"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-8"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "For a research question, refine a digital search with two useful constraints, compare a print and digital source for relevance and authority, and select the material that answers the question.",
        "Integrate a quotation and a faithful paraphrase into a short passage, distinguish borrowed ideas from the learner’s reasoning, and apply a supplied citation format to each source."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.W.9-10.9",
      "title": "Turn close reading into a supported piece",
      "description": "I can make the details of a text do useful work in my own analysis.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.9"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-9"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.9a",
        "ccss-ela.W.9-10.9b"
      ],
      "evidenceStatements": [
        "Compose an analytical, reflective, or research passage using evidence from a literary or informational text; connect each quotation or paraphrase to the learner’s reasoning rather than leaving it as a detached citation."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.9a",
      "title": "Carry literary reading into a written interpretation",
      "description": "I can turn details I notice in literature into an interpretation a reader can check.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.9a"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-9a"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.8",
        "ccss-ela.W.9-10.1a"
      ],
      "evidenceStatements": [
        "Given a source work and a later adaptation with verified attribution, compose an analysis that pairs details from both, explains a meaningful transformation, and supports the interpretation with accurately cited passages.",
        "In an analysis of a literary work, connect a character’s conflicting motives and a consequential choice to the development of a theme, using passages from different points in the work to support the connection."
      ]
    },
    {
      "id": "ccss-ela.W.9-10.9b",
      "title": "Carry nonfiction reading into a supported analysis",
      "description": "I can make my account of a nonfiction text answerable to the details on its pages.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.9-10.9b"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-9-10-9b"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.8",
        "ccss-ela.W.9-10.1b"
      ],
      "evidenceStatements": [
        "Using a nonfiction argument, develop a written or AAC-composed critique that distinguishes the claim, reasoning, and evidence, supports a judgment about relevance and sufficiency, and identifies a specific reasoning or factual problem if present.",
        "Write an analysis tracing a nonfiction text’s central idea through selected sections; show how an added example or qualification changes the idea’s development and distinguish the author’s account from the learner’s evaluation."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.1",
      "title": "Control grammar while respecting context",
      "description": "I can shape complex sentences accurately and explain the conventions behind my choices.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.1"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-1"
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.1b",
        "ccss-ela.L.9-10.2"
      ],
      "evidenceStatements": [
        "Edit an extended passage for grammatical clarity and the specified English register, resolve a genuinely ambiguous construction, and distinguish a needed correction from a legitimate contextual variation."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.1a",
      "title": "Recognize that usage depends on context",
      "description": "I can explain why a language choice may be accepted in one setting and disputed in another.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.1a"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-1a"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.3"
      ],
      "evidenceStatements": [
        "Compare two supplied usage references from different contexts or periods, identify a documented difference, and justify a choice for a specified audience without labeling a speaker’s dialect or identity as deficient."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.1b",
      "title": "Resolve a difficult usage question",
      "description": "I can make a defensible editing choice when reference guides do not give one simple answer.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.1b"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-1b"
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.1a"
      ],
      "evidenceStatements": [
        "For a complex or contested usage problem, consult two supplied references, record any disagreement and the relevant audience convention, then revise or retain the wording with a reason linked to those sources."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.2",
      "title": "Prepare the written details for submission",
      "description": "I can make a complex piece consistent at the level of names, punctuation, and spelling.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.2"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-2"
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.2a",
        "ccss-ela.L.11-12.2b"
      ],
      "evidenceStatements": [
        "Apply a supplied editorial checklist to an extended draft, correcting capitalization, punctuation, and spelling across sections; retain a short correction log showing how the reference resolves a non-obvious case."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.2a",
      "title": "Check when words need a hyphen",
      "description": "I can make word groups easier to read by checking how they should be joined.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.2a"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-2a"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.2"
      ],
      "evidenceStatements": [
        "Use a supplied style guide or dictionary to distinguish a compound modifier before a noun from the corresponding phrase in another position; revise the hyphenation and cite the applicable example or rule."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.2b",
      "title": "Verify unfamiliar specialist spellings",
      "description": "I can keep technical and borrowed words accurate throughout an extended piece.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.2b"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-2b"
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.2c"
      ],
      "evidenceStatements": [
        "Proofread an extended subject-specific passage, verify unfamiliar spellings in an appropriate reference, and correct inconsistent occurrences without changing source quotations or proper names unsupported by the reference."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.3a.reception",
      "title": "Use sentence structure to unpack difficult text",
      "description": "I can work through a demanding sentence by tracing how its parts guide meaning and emphasis.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.3a"
        },
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.3"
        }
      ],
      "subDomain": "sentence-construction",
      "universeRefs": [
        "u.writing.ccss-ela.l-11-12-3",
        "u.writing.ccss-ela.l-11-12-3a"
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.1"
      ],
      "evidenceStatements": [
        "In a complex written or accessible recorded passage, mark the main clause and modifying material, reconstruct the literal relationship, and explain an effect of the original ordering using annotations, text, sign, or AAC.",
        "Compare the original sentence with a supplied rearrangement and a reference example; account for a shift in emphasis or pace without treating syntactic complexity as automatically better."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.10",
      "title": "Maintain writing across different demands",
      "description": "I can adapt a sustained writing practice to the different work my courses require.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.10"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-10"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.10",
        "ccss-ela.W.11-12.4"
      ],
      "evidenceStatements": [
        "Assemble a portfolio spanning a bounded response and a multi-session disciplinary project, show how planning and revision differ with purpose and audience, and propose a useful adjustment to the learner’s routine using the recorded work. Completion is at the learner’s own pace."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.1a",
      "title": "Frame why a disputed claim matters",
      "description": "I can establish the stakes of my position and organize the disagreement around them.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.1a"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-1a"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1a",
        "ccss-ela.W.9-10.1e"
      ],
      "evidenceStatements": [
        "From a substantial issue and source packet, introduce a qualified claim, establish its significance for a specified audience, distinguish a plausible opposing position, and arrange reasons and counterarguments in a purposeful sequence."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.1b",
      "title": "Anticipate a reader’s strongest objection",
      "description": "I can make my case withstand a well-supported challenge from its intended audience.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.1b"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-1b"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.1a",
        "ccss-ela.W.9-10.1b"
      ],
      "evidenceStatements": [
        "Develop a claim and its strongest plausible counterclaim using the most relevant supplied evidence, state the strengths and limitations of both, and adapt the response to a supplied audience profile’s knowledge, concerns, values, or possible assumptions without stereotyping the audience."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.1c",
      "title": "Coordinate an extended argument",
      "description": "I can carry a complex line of reasoning across sections without flattening its qualifications.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.1c"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-1c"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.1b",
        "ccss-ela.W.9-10.1c"
      ],
      "evidenceStatements": [
        "Revise an extended argument so varied sentence patterns and section transitions distinguish support, concession, and rebuttal; trace each transition to the actual logical relationship and remove one misleading connection."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.1d",
      "title": "Adopt a discipline’s argumentative voice",
      "description": "I can argue within a field’s conventions while keeping my judgments accountable to evidence.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.1d"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-1d"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.1d",
        "ccss-ela.L.11-12.1b"
      ],
      "evidenceStatements": [
        "With a disciplinary style exemplar and a draft argument, maintain an appropriate formal register, qualify claims where the evidence warrants, and replace evaluative wording that lacks support while preserving the argument’s position."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.1e",
      "title": "Close an extended argument with its implications",
      "description": "I can draw a final judgment that reflects both the force and the limits of my case.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.1e"
        }
      ],
      "subDomain": "opinion-argument",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-1e"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.1c"
      ],
      "evidenceStatements": [
        "Compose the closing section of an extended argument, connecting its judgment to the established reasoning and acknowledging a consequential limitation or implication without introducing unsupported new evidence."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2",
      "title": "Compose an integrated explanatory work",
      "description": "I can turn a complex body of information into an account a reader can follow and check.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.2a",
        "ccss-ela.W.11-12.2b",
        "ccss-ela.W.11-12.2c",
        "ccss-ela.W.11-12.2d",
        "ccss-ela.W.11-12.2e",
        "ccss-ela.W.11-12.2f"
      ],
      "evidenceStatements": [
        "Produce an extended explanation whose selected content is accurate to supplied sources, whose organization builds understanding, and whose analysis connects its parts; document a revision that improves the whole rather than only a single sentence."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2a",
      "title": "Design a cumulative explanation",
      "description": "I can build an explanation so each section gives the reader what the next section needs.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2a"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2a"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2a",
        "ccss-ela.W.9-10.2f"
      ],
      "evidenceStatements": [
        "Plan and draft a complex explanation with prerequisite ideas introduced before dependent ones; justify a heading, diagram, or accessible media choice by the specific relationship it clarifies."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2b",
      "title": "Develop the most consequential ideas fully",
      "description": "I can decide which details deserve space in a demanding explanation.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2b"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2b"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.2a",
        "ccss-ela.W.9-10.2b"
      ],
      "evidenceStatements": [
        "Using a substantial source set and stated audience needs, develop a central idea with a useful extended definition, significant evidence, and an illustrative example; explain why a less relevant detail was excluded."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2c",
      "title": "Connect complex ideas without oversimplifying",
      "description": "I can guide readers across a difficult relationship while keeping its conditions visible.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2c"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2c"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.2b",
        "ccss-ela.W.9-10.2c"
      ],
      "evidenceStatements": [
        "Revise section transitions and sentence structure to express a conditional, causal, or qualifying relationship accurately; preserve exceptions in the source material and vary how the connections are expressed."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2d",
      "title": "Make an unfamiliar concept accessible",
      "description": "I can use an exact term and a carefully bounded comparison to explain a difficult idea.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2d"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2d"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.2b",
        "ccss-ela.W.9-10.2d"
      ],
      "evidenceStatements": [
        "Explain a complex concept with accurate field-specific terms and an analogy, simile, or metaphor; identify where the comparison helps and where it stops matching the concept so it does not create a misconception."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2e",
      "title": "Sustain a field-appropriate explanatory voice",
      "description": "I can keep a long explanation consistent with the kind of evidence its field expects.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2e"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2e"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.2e",
        "ccss-ela.L.11-12.1b"
      ],
      "evidenceStatements": [
        "Edit several sections using a supplied disciplinary exemplar, maintain a formal informational stance, distinguish supported findings from interpretation, and retain justified uncertainty consistently."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.2f",
      "title": "Explain the significance of a complex account",
      "description": "I can show what follows from my explanation and where its reach ends.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.2f"
        }
      ],
      "subDomain": "informative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-2f"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.2c",
        "ccss-ela.W.11-12.2d"
      ],
      "evidenceStatements": [
        "Construct a concluding section that draws a supported implication or significance from the developed account and states a relevant boundary without merely repeating the introduction."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3",
      "title": "Sustain a purposeful narrative",
      "description": "I can hold together a complex story through the choices that shape its reader’s experience.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.3a",
        "ccss-ela.W.11-12.3b",
        "ccss-ela.W.11-12.3c",
        "ccss-ela.W.11-12.3d",
        "ccss-ela.W.11-12.3e"
      ],
      "evidenceStatements": [
        "Produce a sustained real or imagined narrative with coordinated viewpoints or threads, purposeful details, coherent sequencing, and an earned ending; explain one major revision through before/after passages."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3a",
      "title": "Open a narrative with meaningful stakes",
      "description": "I can make a reader care about an unfolding situation while establishing whose view shapes it.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3a"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3a"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.3a",
        "ccss-ela.W.9-10.3"
      ],
      "evidenceStatements": [
        "Compose an opening that establishes a significant problem or observation, positions the narrator and relevant characters, and leads into the first development with enough cues to follow the viewpoint."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3b",
      "title": "Coordinate narrative threads",
      "description": "I can let dialogue, reflection, and connected storylines deepen one another.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3b"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3b"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.3a",
        "ccss-ela.W.9-10.3b"
      ],
      "evidenceStatements": [
        "Develop a scene sequence in which dialogue or an accessible equivalent, reflection, and a secondary plot thread reveal a consequential change; annotate how a pacing choice affects that development."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3c",
      "title": "Steer events toward a deliberate effect",
      "description": "I can arrange story moments so their accumulating effect supports the ending I intend.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3c"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3c"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.3b",
        "ccss-ela.W.9-10.3c"
      ],
      "evidenceStatements": [
        "Use two sequencing techniques in a narrative, maintain comprehensible time relationships, and show how the order builds a chosen tone and outcome; revise a scene whose placement undermines that purpose."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3d",
      "title": "Make narrative detail carry meaning",
      "description": "I can choose precise details that reveal more than a scene’s surface.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3d"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3d"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.3b",
        "ccss-ela.W.9-10.3d"
      ],
      "evidenceStatements": [
        "Revise a scene so selected concrete and sensory details establish setting while also revealing character or tension; connect each retained detail to its purpose and remove a distracting ornamental detail."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.3e",
      "title": "Resolve a narrative with earned reflection",
      "description": "I can finish a story in a way that lets its consequences remain meaningful.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.3e"
        }
      ],
      "subDomain": "narrative",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-3e"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.3c",
        "ccss-ela.W.9-10.3e"
      ],
      "evidenceStatements": [
        "Compose an ending that follows the narrative’s established events, reflects on an experience or resolution, and supports its degree of closure or deliberate uncertainty with earlier details."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.4",
      "title": "Align an extended work with its purpose",
      "description": "I can make the development, structure, and voice of a long piece answer the same brief.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.4"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-4"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.4",
        "ccss-ela.W.9-10.5"
      ],
      "evidenceStatements": [
        "Audit an extended draft against a stated task and audience, locate a mismatch among its development, organization, and style, and revise across sections so the piece consistently serves its intended purpose."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.5.replanning",
      "title": "Replan when revision alone is insufficient",
      "description": "I can rebuild a piece around its most important purpose when the current approach is not working.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.5"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-5"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.4",
        "ccss-ela.L.11-12.2"
      ],
      "evidenceStatements": [
        "Given a draft and audience brief, prioritize a substantive problem, test a new plan or rewritten opening, and choose the more effective approach with evidence from both versions.",
        "Carry the selected plan into a revised section and complete an editing pass for grammar, spelling, and punctuation without treating surface correction as a substitute for the needed structural change."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.6",
      "title": "Keep a digital work responsive to new evidence",
      "description": "I can update a shared draft when feedback or new information changes what readers need.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.6"
        }
      ],
      "subDomain": "revision",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-6"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.6",
        "ccss-ela.W.11-12.4"
      ],
      "evidenceStatements": [
        "In a private collaborative workspace, create an initial argument or explanation, complete the practice publishing workflow, and collect substantive feedback and a new source that affects its content.",
        "Revise the work in response to the feedback and new information, retain a change record, update its private or simulated publication, and verify that the designated practice reader receives the corrected content with working links and accessible presentation."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.7.adaptive-inquiry",
      "title": "Resize an inquiry to the evidence",
      "description": "I can turn a broad research interest into questions that remain answerable as the evidence changes.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.7"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-7"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.7.sustained",
        "ccss-ela.W.11-12.8.retrieval-citation"
      ],
      "evidenceStatements": [
        "Complete a bounded inquiry and an extended inquiry from self-generated questions, revise each question’s scope when evidence requires it, and combine findings from multiple sources into an answer with stated limits."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.8.retrieval-citation",
      "title": "Trace a disciplined source search",
      "description": "I can make my search and citations strong enough for a reader to retrace my research.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.8"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-8"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.8",
        "ccss-ela.W.9-10.7.sustained"
      ],
      "evidenceStatements": [
        "Use advanced search constraints to locate complementary authoritative print/digital sources for a specific task, record why each is useful, and revise a source set that relies too heavily on one account.",
        "Integrate selected material with accurate quotation or paraphrase and complete references in a supplied standard style; verify that every borrowed idea can be traced to its source."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.9",
      "title": "Sustain analysis with textual evidence",
      "description": "I can keep my own line of analysis visible while drawing on demanding texts.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.9"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-9"
      ],
      "prerequisites": [
        "ccss-ela.W.11-12.9a",
        "ccss-ela.W.11-12.9b"
      ],
      "evidenceStatements": [
        "Compose an extended analysis, reflection, or research section that combines accurate textual evidence with the learner’s interpretation, addresses a plausible alternative reading, and makes each source’s role clear."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.9a",
      "title": "Develop literary analysis across demanding works",
      "description": "I can build an interpretation that brings a demanding work’s details and its larger concerns together.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.9a"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-9a"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.9a",
        "ccss-ela.W.11-12.1a"
      ],
      "evidenceStatements": [
        "With verified foundational American works and context notes from the eighteenth, nineteenth, and early twentieth centuries, select at least two works from the same period, compare their treatment of a theme or topic in an analytical piece, and substantiate the interpretation with details from each work.",
        "Compose an analysis of how two themes interact across a literary work, using details from earlier and later passages to explain a change or tension and acknowledging an interpretation the text leaves unresolved."
      ]
    },
    {
      "id": "ccss-ela.W.11-12.9b",
      "title": "Develop a critical account of consequential nonfiction",
      "description": "I can sustain a written judgment about an influential text by examining what its reasoning and design accomplish.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "W.11-12.9b"
        }
      ],
      "subDomain": "research",
      "universeRefs": [
        "u.writing.ccss-ela.w-11-12-9b"
      ],
      "prerequisites": [
        "ccss-ela.W.9-10.9b",
        "ccss-ela.W.11-12.1b"
      ],
      "evidenceStatements": [
        "Using verified U.S. judicial and public-advocacy excerpts, develop an evidence-grounded critique of a constitutional/legal inference and of an advocacy text’s premises and purpose; distinguish historical reasoning from unverified current legal claims.",
        "Compose a critical response to the organization of a complex nonfiction text, show how a particular sequence of sections helps or hinders its explanation or argument, and support the judgment with cited details rather than a personal preference for layout."
      ]
    },
  ],
};
