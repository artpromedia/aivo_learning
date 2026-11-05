import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — English Language Arts, High School (9–12).
 * Source: http://www.corestandards.org/ELA-Literacy/ (public domain).
 *
 * AI-DRAFT — anchored to real CCSS-ELA HS strand codes (RL, RI, W, SL, L).
 * NOT YET reviewed by a credentialed secondary ELA curriculum designer;
 * runtime should treat skills as `scaffold` quality (see
 * `sage.coverageMatrix`) until SME sign-off.
 *
 * CCSS-ELA at HS is banded as 9–10 and 11–12. We model both bands with
 * representative skills across Reading Literature, Reading Informational
 * Text, Writing, Speaking & Listening, and Language. Prerequisites are
 * within this graph.
 */
export const ccssEla9To12: SkillGraph = {
  id: "ccss-ela-9-12",
  title: "English Language Arts — Grades 9–12 (CCSS HS, AI-draft)",
  version: "1.0.0",
  source: "Common Core State Standards for English Language Arts, Grades 9–12 (2010)",
  framework: "CCSS-ELA",
  subject: "ela",
  gradeBand: "9",
  skills: [
    // ---- 9–10: Reading Literature ----
    {
      id: "ccss-ela.RL.9-10.1",
      title: "Cite strong textual evidence for analysis",
      description:
        "I can cite strong, specific evidence from a text to support what I say it means.",
      subject: "ela",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.9-10.1" }],
      prerequisites: [],
      // Graph-local entry point: The literary-evidence prerequisite ccss-ela.8.RL.1 lives in k12w1-reading-k-8; this marker opens the existing HS graph only.
      entryPoint: true,
      subDomain: "literature",
      universeRefs: ["u.reading.ccss-ela.rl-9-10-1"],
      evidenceStatements: [
        "For a claim about a literary passage's direct meaning, select strong, specific supporting details and connect each to the claim using annotations, explanation cards, text, sign, or AAC.",
        "For a reasonable inference about the passage, connect relevant details to the proposed meaning and distinguish those details from a quotation that does not support it."
      ],
    },
    {
      id: "ccss-ela.RL.9-10.2",
      title: "Determine theme and summarize",
      description:
        "I can identify a theme of a literary text and summarize it without my own opinions.",
      subject: "ela",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.9-10.2" }],
      prerequisites: ["ccss-ela.RL.9-10.1"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss-ela.rl-9-10-2"],
      evidenceStatements: [
        "Select or assemble a defensible theme statement for a literary work and attach supporting details from the text.",
        "Construct an accurate concise summary of the work that leaves out personal approval, disapproval, and unsupported interpretation."
      ],
    },
    {
      id: "ccss-ela.RL.9-10.4",
      title: "Analyze word choice and tone",
      description:
        "I can analyze how an author's word choices shape meaning and tone in a literary text.",
      subject: "ela",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.9-10.4" }],
      prerequisites: ["ccss-ela.RL.9-10.2"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss-ela.rl-9-10-4"],
      evidenceStatements: [
        "Mark word choices in a literary passage and connect their contextual meanings or associations to the passage's meaning and tone.",
        "Compare the original choices with supplied neutral replacements and account for the combined effect that is lost or altered."
      ],
    },

    // ---- 9–10: Reading Informational ----
    {
      id: "ccss-ela.RI.9-10.6",
      title: "Identify author's point of view and rhetoric",
      description:
        "I can identify an author's point of view and analyze how they use rhetoric to advance it.",
      subject: "ela",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RI.9-10.6" }],
      prerequisites: ["ccss-ela.RL.9-10.1"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss-ela.ri-9-10-6"],
      evidenceStatements: [
        "Identify a nonfiction writer's point of view using specific textual details and distinguish it from an unsupported personal opinion attributed to the writer.",
        "Connect a rhetorical choice to how the writer advances that point of view, communicating the relationship through annotations, selected evidence, text, sign, or AAC."
      ],
    },
    {
      id: "ccss-ela.RI.9-10.8",
      title: "Evaluate an argument for validity",
      description:
        "I can evaluate whether an author's reasoning is valid and the evidence is sufficient.",
      subject: "ela",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RI.9-10.8" }],
      prerequisites: ["ccss-ela.RI.9-10.6"],
      subDomain: "argument-rhetoric",
      universeRefs: ["u.reading.ccss-ela.ri-9-10-8"],
      evidenceStatements: [
        "For an argument, link the stated premises to the conclusion and judge whether that inference is warranted, identifying the step that supports the judgment.",
        "Evaluate whether the presented evidence is sufficient for the argument's claim and identify a gap when the evidence does not establish that claim."
      ],
    },

    // ---- 9–10: Writing ----
    {
      id: "ccss-ela.W.9-10.1",
      title: "Write an argument with claims and evidence",
      description:
        "I can write an argument that introduces a precise claim, supports it with evidence, and addresses counterclaims.",
      subject: "ela",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.9-10.1" }],
      prerequisites: ["ccss-ela.RI.9-10.8"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss-ela.w-9-10-1"],
      evidenceStatements: [
        "Compose an argument introducing a precise claim, support it with relevant evidence, and address a distinct counterclaim using an accurately represented opposing position."
      ],
    },
    {
      id: "ccss-ela.W.9-10.2",
      title: "Write an informative/explanatory text",
      description:
        "I can write an organized informational text that develops a topic with relevant facts and examples.",
      subject: "ela",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.9-10.2" }],
      prerequisites: [],
      // Graph-local entry point: informative-composition foundations are in k12w1-writing-k-8. The exact matched grade-10 writing skill remains separately completed; lettered refinements receive explicit draft skills.
      entryPoint: true,
      subDomain: "informative",
      universeRefs: ["u.writing.ccss-ela.w-9-10-2"],
      evidenceStatements: [
        "Compose an organized informational passage that develops its topic with accurate relevant facts and examples from a supplied source set, grouping details so a reader can follow the explanation."
      ],
    },
    {
      id: "ccss-ela.W.9-10.7",
      title: "Conduct short research projects",
      description:
        "I can conduct a short research project drawing on multiple sources to answer a question.",
      subject: "ela",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.9-10.7" }],
      prerequisites: ["ccss-ela.W.9-10.2"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss-ela.w-9-10-7"],
      evidenceStatements: [
        "Complete a bounded research task that answers a question using relevant information from at least two sources and identifies which source supports each part of the answer."
      ],
    },

    // ---- 9–10: Speaking & Listening, Language ----
    {
      id: "ccss-ela.SL.9-10.4",
      title: "Present findings clearly and concisely",
      description:
        "I can present information so listeners can follow my reasoning, with appropriate eye contact and pacing.",
      subject: "ela",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "SL.9-10.4" }],
      prerequisites: ["ccss-ela.W.9-10.7"],
      subDomain: "expressive-language",
      universeRefs: ["u.speech.ccss-ela.sl-9-10-4"],
      evidenceStatements: [
        "Presents information with connected reasoning and an order that the audience can follow, using speech, sign, AAC, or another accessible presentation mode.",
        "Uses comfortable pacing, pauses, or playback and navigation controls and checks audience access through agreed feedback rather than requiring eye contact.",
      ],
    },
    {
      id: "ccss-ela.L.9-10.1",
      title: "Demonstrate command of standard English grammar",
      description:
        "I can use parallel structure and various phrase / clause types to convey meaning clearly.",
      subject: "ela",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.9-10.1" }],
      prerequisites: [],
      // Both lettered parts are explicitly taught by the unchanged description. Graph-local entry point: earlier sentence foundations live in K–8 ELA/writing graphs.
      entryPoint: true,
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss-ela.l-9-10-1", "u.writing.ccss-ela.l-9-10-1a", "u.writing.ccss-ela.l-9-10-1b"],
      evidenceStatements: [
        "Revise a sentence containing nonparallel items so the coordinated parts have matching grammatical forms while retaining the intended meaning.",
        "Construct or revise sentences using noun, verb, adjectival, adverbial, participial, prepositional, and absolute phrases and independent, dependent, noun, relative, and adverbial clauses; connect each selected structure to the meaning it conveys. Work may be typed, dictated, signed into text, or composed with AAC."
      ],
    },

    // ---- 11–12: Reading Literature ----
    {
      id: "ccss-ela.RL.11-12.2",
      title: "Analyze how two or more themes interact",
      description:
        "I can determine two or more themes of a text and analyze how they build on each other.",
      subject: "ela",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.11-12.2" }],
      prerequisites: ["ccss-ela.RL.9-10.2"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss-ela.rl-11-12-2"],
      evidenceStatements: [
        "Identify two or more defensible themes in a literary work and connect each to supporting passages.",
        "Trace a relationship between the themes across the work and show how one reinforces, qualifies, or complicates another."
      ],
    },
    {
      id: "ccss-ela.RL.11-12.5",
      title: "Analyze how authorial choices shape structure",
      description:
        "I can analyze how an author's choices about structure (order, mystery, climax) create effects like tension or surprise.",
      subject: "ela",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.11-12.5" }],
      prerequisites: ["ccss-ela.RL.9-10.4"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss-ela.rl-11-12-5"],
      evidenceStatements: [
        "For an ordering or disclosure choice in a literary work, connect the reader's changing information to an effect such as tension or surprise.",
        "Use a passage around a climax or delayed explanation to show how the structural choice produces the claimed effect."
      ],
    },

    // ---- 11–12: Reading Informational ----
    {
      id: "ccss-ela.RI.11-12.7",
      title: "Integrate information from multiple sources / media",
      description:
        "I can integrate information from multiple sources in different formats to answer a question.",
      subject: "ela",
      gradeBand: "12",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RI.11-12.7" }],
      prerequisites: ["ccss-ela.RI.9-10.8"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss-ela.ri-11-12-7"],
      evidenceStatements: [
        "Combine relevant information from at least two sources in different formats into a supported answer to a question.",
        "Attach each part of the combined answer to its originating source so a reader can distinguish the sources' contributions."
      ],
    },
    {
      id: "ccss-ela.RI.11-12.8",
      title: "Evaluate seminal US documents",
      description:
        "I can evaluate the reasoning in seminal US texts (e.g. Constitution, landmark decisions).",
      subject: "ela",
      gradeBand: "12",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RI.11-12.8" }],
      prerequisites: ["ccss-ela.RI.9-10.8"],
      subDomain: "argument-rhetoric",
      universeRefs: ["u.reading.ccss-ela.ri-11-12-8"],
      evidenceStatements: [
        "With a historically significant U.S. constitutional or judicial excerpt and verified context notes, reconstruct how a stated principle supports a conclusion using a premise-to-conclusion diagram, selected textual evidence, or AAC.",
        "Evaluate a specific step in that reasoning, distinguishing a constitutional principle, legal argument, or advocacy premise from an unsupported factual assumption.",
        "For a sourced public-advocacy excerpt, connect a premise to the advocated action and assess whether the reasoning supports that purpose, marking the premise, conclusion, and any unsupported step through annotations or AAC."
      ],
    },

    // ---- 11–12: Writing & Research ----
    {
      id: "ccss-ela.W.11-12.1",
      title: "Write an extended argument with nuanced claims",
      description:
        "I can write an extended argument that develops nuanced claims, distinguishes them from counterclaims, and uses sustained evidence.",
      subject: "ela",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.11-12.1" }],
      prerequisites: ["ccss-ela.W.9-10.1"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss-ela.w-11-12-1"],
      evidenceStatements: [
        "Produce an extended argument with a qualified claim distinguished from plausible counterclaims, sustaining the claim with relevant evidence across sections and connecting that evidence to the developing reasoning."
      ],
    },
    {
      id: "ccss-ela.W.11-12.7",
      title: "Conduct a sustained research project",
      description:
        "I can conduct a sustained research project, synthesizing multiple sources to answer a self-generated question.",
      subject: "ela",
      gradeBand: "12",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.11-12.7" }],
      prerequisites: ["ccss-ela.W.9-10.7", "ccss-ela.RI.11-12.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss-ela.w-11-12-7"],
      evidenceStatements: [
        "Carry a self-generated question through a multi-session research project and synthesize findings from multiple sources into a supported answer that retains each source’s contribution."
      ],
    },

    // ---- 11–12: Speaking & Language ----
    {
      id: "ccss-ela.SL.11-12.3",
      title: "Evaluate a speaker's reasoning and rhetoric",
      description:
        "I can evaluate a speaker's point of view, premises, and use of evidence and rhetoric.",
      subject: "ela",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "SL.11-12.3" }],
      prerequisites: ["ccss-ela.RI.9-10.8"],
      subDomain: "receptive-language",
      universeRefs: ["u.speech.ccss-ela.sl-11-12-3"],
      evidenceStatements: [
        "Evaluates a speaker’s perspective and premises, traces links between ideas, and judges how the evidence supports the reasoning in an accessible transcript or presentation.",
        "Analyzes word choice, emphasis, and tone as rhetorical choices, supports the evaluation with specific presented details, and explains a limit or alternative interpretation through text, sign, AAC, or speech.",
      ],
    },
    {
      id: "ccss-ela.L.11-12.3",
      title: "Apply knowledge of language to make effective choices",
      description:
        "I can vary syntax for effect and apply an understanding of style in my writing and speaking.",
      subject: "ela",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.11-12.3" }],
      prerequisites: ["ccss-ela.L.9-10.1"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss-ela.l-11-12-3", "u.writing.ccss-ela.l-11-12-3a"],
      evidenceStatements: [
        "Produce two sentence arrangements for the same intended meaning, select the one that achieves a specified effect in writing or an accessible presentation, and explain the difference using an available syntax reference when needed.",
        "Adapt the style of a composed message for a stated situation and identify the language choice that makes the adaptation effective."
      ],
    },
  ],
};
