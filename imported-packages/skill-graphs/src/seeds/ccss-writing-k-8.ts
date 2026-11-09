import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — Writing, Grades K–8.
 * Source: http://www.corestandards.org/ELA-Literacy/W/ (released 2010,
 * public domain).
 *
 * Writing is currently not seeded anywhere in the repo — `ccss-ela-k.ts`
 * folds a single opinion-writing skill in with ELA, but
 * `scripts/curriculum-coverage-check.mjs` treats `writing` as a
 * standalone subject (skill-id substring `writing`). This pack provides
 * the first dedicated Writing K-8 graph and uses the `writing` subject
 * value so the audit's skill-id regex matches.
 *
 * Note: `Subject` in `../types.ts` does not yet enumerate `"writing"` as
 * a coarse bucket (writing is canonically a strand of ELA). We declare
 * the graph at `subject: "writing" as unknown as "ela"` and embed the substring `writing` into
 * every skill id and skill `subject` cast, which is sufficient for both
 * `validateGraph` and the coverage check (which keys off skill id text).
 */
export const ccssWritingK8: SkillGraph = {
  id: "ccss-writing-k-8",
  title: "Writing — Grades K–8 (CCSS-aligned)",
  version: "1.0.0",
  source: "Common Core State Standards for ELA Writing strand, Grades K–8 (2010)",
  framework: "CCSS-ELA",
  // Coarse subject bucket = ELA; the skill-level metadata below carries
  // the `writing.` prefix so coverage tooling counts these as writing.
  subject: "writing" as unknown as "ela",
  gradeBand: "K",
  skills: [
    // ---- Kindergarten ----
    {
      id: "ccss-writing.K.W.1",
      title: "Opinion writing: state a topic and an opinion",
      description: "I can draw, dictate, or write to tell what book I like and why.",
      subject: "writing" as unknown as "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "K.W.1" }],
      prerequisites: [],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-k-1"],
      evidenceStatements: [
        "Produces an opinion piece about a named topic or book by drawing, dictating, writing, or assembling pictures and words",
        "States or shows what they think about the topic, such as liking or not liking it, with a preference word",
      ],
      // K12-2 annotation: deliberate progression start for the opinion
      // strand (no id/title/description/frameworkRefs/prereq changes).
      entryPoint: true,
    },
    {
      id: "ccss-writing.K.W.3",
      title: "Narrative writing: tell about one event",
      description:
        "I can draw or write about something that happened to me, in the order it happened.",
      subject: "writing" as unknown as "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "K.W.3" }],
      prerequisites: [],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-k-3"],
      // K12-2 adversarial-review fix: the attested description has no
      // reaction component, so W.K.3's provide-a-reaction clause moved to
      // the scope remainder ccss-writing.K.W.3.reaction in
      // k12w1-writing-k-8 (both list the entry; scope_conflict in the SME
      // sheet).
      evidenceStatements: [
        "Narrates a real event by drawing, dictating, writing, or sequencing picture cards in the order it happened",
        "Tells, signs, or shows which part of their piece happened first and which came after",
      ],
      // K12-2 annotation: deliberate progression start for the narrative
      // strand.
      entryPoint: true,
    },

    // ---- Grade 1 ----
    {
      id: "ccss-writing.1.W.2",
      title: "Informational writing: name a topic",
      description: "I can write to share facts about a topic and close with one sentence about it.",
      subject: "writing" as unknown as "ela",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "1.W.2" }],
      prerequisites: [],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-1-2"],
      evidenceStatements: [
        "Writes, dictates, or assembles a piece that names a topic and gives at least two facts about it",
        "Closes the piece with an ending sentence or phrase about the topic",
      ],
      // K12-2 annotation: graph-local entry point — the informative
      // progression's K step (W.K.2) is a K12-2 draft skill in the
      // k12w1-writing-k-8 graph, which this attested graph cannot
      // reference (see sme-review-writing.md).
      entryPoint: true,
    },
    {
      id: "ccss-writing.1.W.5",
      title: "Revise writing with help",
      description: "I can use feedback from a grown-up or friend to make my writing better.",
      subject: "writing" as unknown as "ela",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "1.W.5" }],
      prerequisites: ["ccss-writing.K.W.1"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-1-5"],
      // K12-2 adversarial-review fix: the attested description is
      // feedback-response only, so W.1.5's focus-on-a-topic clause moved
      // to the scope remainder ccss-writing.1.W.5.topic-focus in
      // k12w1-writing-k-8 (both list the entry; scope_conflict in the SME
      // sheet).
      evidenceStatements: [
        "After hearing a peer's or adult's question or suggestion, adds a detail or word that strengthens the draft",
        "Shows or tells which suggestion they acted on and where the piece changed",
      ],
    },

    // ---- Grade 2 ----
    {
      id: "ccss-writing.2.W.1",
      title: "Opinion writing with linking words",
      description:
        "I can write an opinion piece that uses linking words like 'because' and 'also'.",
      subject: "writing" as unknown as "ela",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "2.W.1" }],
      prerequisites: ["ccss-writing.1.W.2"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-2-1"],
      // K12-2 adversarial-review fix: the attested description promises
      // only an opinion piece that uses linking words, so W.2.1's
      // supply-reasons and concluding-statement clauses moved to the
      // scope remainder ccss-writing.2.W.1.reasons-closure in
      // k12w1-writing-k-8 (both list the entry; scope_conflict in the SME
      // sheet).
      evidenceStatements: [
        "Writes, types, or dictates an opinion piece that names its topic or book and states an opinion about it",
        "Joins the opinion and the ideas around it with linking words such as because and also",
      ],
    },
    {
      id: "ccss-writing.2.W.3",
      title: "Narrative writing with details",
      description:
        "I can write a story with a beginning, middle, and end that includes details about what happened.",
      subject: "writing" as unknown as "ela",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "2.W.3" }],
      prerequisites: ["ccss-writing.K.W.3"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-2-3"],
      evidenceStatements: [
        "Writes, types, or dictates a story about one elaborated event or a short series, in the order it happened",
        "Includes details about actions, thoughts, and feelings, uses time-order words, and closes the story",
      ],
    },

    // ---- Grade 3 ----
    {
      id: "ccss-writing.3.W.4",
      title: "Produce coherent writing for a task and audience",
      description:
        "I can write so my idea is clear, and I can pick how to share it based on who's reading.",
      subject: "writing" as unknown as "ela",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "3.W.4" }],
      prerequisites: ["ccss-writing.2.W.1"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-3-4"],
      evidenceStatements: [
        "With adult guidance, produces a piece whose development and organization match the given task and purpose",
        "Adjusts a draft's structure or level of detail when the task or intended reader changes",
      ],
    },

    // ---- Grade 4 ----
    {
      id: "ccss-writing.4.W.2",
      title: "Informative/explanatory writing with grouped facts",
      description: "I can write an article that groups related facts and includes a closing.",
      subject: "writing" as unknown as "ela",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "4.W.2" }],
      prerequisites: ["ccss-writing.1.W.2"],
      subDomain: "informative",
      // Parent extension: the attested description ("groups related
      // facts and includes a closing") honestly covers the umbrella and
      // letter e (concluding statement tied to the information); letters
      // a-d are K12-2 draft skills in k12w1-writing-k-8.
      universeRefs: ["u.writing.ccss.w-4-2", "u.writing.ccss.w-4-2e"],
      evidenceStatements: [
        "Writes an article that keeps related facts grouped together in paragraphs",
        "Closes with a concluding statement or section tied to the information the article presented",
      ],
    },
    {
      id: "ccss-writing.4.W.5",
      title: "Plan, revise, and edit",
      description: "I can plan my writing, revise it based on feedback, and edit it for clarity.",
      subject: "writing" as unknown as "ela",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "4.W.5" }],
      prerequisites: ["ccss-writing.1.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-4-5"],
      evidenceStatements: [
        "Plans a piece before drafting, then revises it with guidance and support from peers and adults",
        "Edits the revised draft for clarity in a distinct pass, acting on specific feedback",
      ],
    },

    // ---- Grade 5 ----
    {
      id: "ccss-writing.5.W.1",
      title: "Opinion writing with logically grouped reasons",
      description:
        "I can write an opinion that groups my reasons logically and supports them with facts.",
      subject: "writing" as unknown as "ela",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "5.W.1" }],
      prerequisites: ["ccss-writing.2.W.1"],
      subDomain: "opinion-argument",
      // Parent extension, narrowed by the K12-2 adversarial review: the
      // attested description ("groups my reasons logically and supports
      // them with facts") honestly covers only letter a's STRUCTURE
      // clause and letter b (reasons backed by facts, in order). W.5.1a's
      // introduce-the-topic/state-an-opinion clause moved to the scope
      // remainder ccss-writing.5.W.1.intro-stance in k12w1-writing-k-8
      // (both list w-5-1a; scope_conflict in the SME sheet), and the
      // w-5-1 umbrella is carried by the whole-piece integration skill
      // ccss-writing.5.W.1.whole-piece there, not by this skill. Letters
      // c and d are K12-2 draft skills in k12w1-writing-k-8.
      universeRefs: ["u.writing.ccss.w-5-1a", "u.writing.ccss.w-5-1b"],
      evidenceStatements: [
        "Groups the reasons of an opinion piece into logical clusters, keeping related reasons together",
        "Orders the reasons deliberately and backs each with facts and details",
      ],
    },

    // ---- Grade 6 ----
    {
      id: "ccss-writing.6.W.2",
      title: "Informative writing with relevant evidence",
      description:
        "I can write a clear, organised piece that uses facts, definitions, and quotations from sources.",
      subject: "writing" as unknown as "ela",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "6.W.2" }],
      prerequisites: ["ccss-writing.4.W.2"],
      subDomain: "informative",
      // Parent extension: the attested description ("uses facts,
      // definitions, and quotations from sources") honestly covers the
      // umbrella and letter b (develop with relevant facts, definitions,
      // details, quotations); letters a, c, d, e, f are K12-2 draft
      // skills in k12w1-writing-k-8.
      universeRefs: ["u.writing.ccss.w-6-2", "u.writing.ccss.w-6-2b"],
      evidenceStatements: [
        "Writes a clear, organized informative piece developing its topic with relevant facts, definitions, concrete details, and quotations",
        "Draws that development from sources, keeping each piece of information relevant to its section",
      ],
    },
    {
      id: "ccss-writing.6.W.9",
      title: "Draw evidence from texts to support analysis",
      description: "I can pull evidence from what I read to support my own ideas in writing.",
      subject: "writing" as unknown as "ela",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "6.W.9" }],
      prerequisites: [],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-6-9"],
      // K12-2 adversarial-review fix: first evidence statement rewritten
      // as an item-level behavior (was the W.6.9 standard text with
      // "written" inserted, same defect as the grade-7/8 W.9 umbrellas).
      evidenceStatements: [
        "Backs a point in their own written analysis with a passage chosen from a story or an article, naming where it came from",
        "Ties each piece of cited evidence to the specific idea it supports",
      ],
      // K12-2 annotation: graph-local entry point — its true
      // prerequisites (grade-5 evidence skills) are K12-2 draft skills
      // in k12w1-writing-k-8, which this attested graph cannot
      // reference (see sme-review-writing.md).
      entryPoint: true,
    },

    // ---- Grade 7 ----
    {
      id: "ccss-writing.7.W.1",
      title: "Argument writing with logical reasoning",
      description:
        "I can write an argument with clear reasons, evidence, and acknowledgement of other views.",
      subject: "writing" as unknown as "ela",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "7.W.1" }],
      prerequisites: ["ccss-writing.5.W.1"],
      subDomain: "opinion-argument",
      // Parent extension: the attested description ("clear reasons,
      // evidence, and acknowledgement of other views") honestly covers
      // the umbrella and letter a (introduce claims, acknowledge
      // alternate or opposing claims, organize logically); letters b-e
      // are K12-2 draft skills in k12w1-writing-k-8.
      universeRefs: ["u.writing.ccss.w-7-1", "u.writing.ccss.w-7-1a"],
      evidenceStatements: [
        "Writes an argument that introduces its claims and acknowledges alternate or opposing claims",
        "Organizes the reasons and evidence logically so the claim, counterclaim, and support are each in view",
      ],
    },

    // ---- Grade 8 ----
    {
      id: "ccss-writing.8.W.4",
      title: "Produce clear and coherent writing across types",
      description:
        "I can produce writing where the style and structure match the task, purpose, and audience.",
      subject: "writing" as unknown as "ela",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "8.W.4" }],
      prerequisites: ["ccss-writing.3.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-8-4"],
      // K12-2 adversarial-review fix: first evidence statement rewritten
      // as an item-level behavior (was the W.8.4 standard text verbatim).
      evidenceStatements: [
        "Given two assignments with different purposes and audiences, drafts each so a peer can tell from the writing alone which assignment it answers",
        "Matches structure and register choices to the assignment across different genres",
      ],
    },
    {
      id: "ccss-writing.8.W.5",
      title: "Strengthen writing through planning, revising, editing",
      description:
        "I can plan, revise, edit, and sometimes try a new approach to make my writing sharper.",
      subject: "writing" as unknown as "ela",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "8.W.5" }],
      prerequisites: ["ccss-writing.4.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-8-5"],
      evidenceStatements: [
        "Strengthens a piece through planning, revising, editing, rewriting, or trying a new approach, with some peer and adult support",
        "Judges each change by how well purpose and audience have been addressed",
      ],
    },
  ],
};
