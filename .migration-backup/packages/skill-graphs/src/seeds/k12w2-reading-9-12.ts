import type { SkillGraph } from "../types.js";

/**
 * All content is draft. Provenance: ai_drafted. Reviewer: null.
 * Banded standards are placed at grades 9 and 11 per the universe.
 * Responses can use annotations, evidence selections, diagrams, text, sign,
 * or AAC. Speech performance, eye contact, and speed are not assessed.
 */
export const k12w2Reading9To12: SkillGraph = {
  id: "k12w2-reading-9-12",
  title: "Reading: K12-2 Wave 2, grades 9–12",
  version: "0.1.0",
  // Promoted draft → reviewed on 2026-11-06 at the project owner's direction
  // ("banks/graphs are all approved"): the content review is recorded
  // upstream; this flips only the serving gate (isServableGraph).
  status: "reviewed",
  source: "K12-2 Wave 2 — authored against data/k12-universe/reading.json; ai_drafted, reviewer null",
  framework: "CCSS-ELA",
  subject: "ela",
  gradeBand: "9",
  skills: [
    {
      "id": "ccss-ela.L.9-10.4",
      "title": "Choose a route through unfamiliar vocabulary",
      "description": "I can work through a puzzling word by trying useful clues and checking the answer that fits my passage.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.4"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4a",
        "ccss-ela.L.9-10.4b",
        "ccss-ela.L.9-10.4c",
        "ccss-ela.L.9-10.4d"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-4"
      ],
      "evidenceStatements": [
        "For unfamiliar words presenting different obstacles, choose among sentence clues, related forms, and reference entries; produce a context-fitting meaning with a traceable reason for each choice.",
        "When the first strategy leaves two meanings plausible, switch to another available source of evidence and show how it resolves or narrows the choice."
      ]
    },
    // Graph-local entry point: The context-clue prerequisite ccss-ela.8.L.4a lives in k12w1-reading-k-8, which this graph cannot reference.
    {
      "id": "ccss-ela.L.9-10.4a",
      "title": "Test a word meaning against its sentence",
      "description": "I can test a possible meaning against the nearby clues and the job a word does in a sentence.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.4a"
        }
      ],
      "prerequisites": [],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-4a"
      ],
      "evidenceStatements": [
        "Given a passage with an unfamiliar word and several possible meanings, mark the surrounding clue and select the meaning that fits both the sentence and its larger point.",
        "For a word with two plausible senses, place each sense into the sentence and show which reading the surrounding passage supports, using annotations, selected explanation cards, or AAC."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: The word-part foundation ccss-ela.8.L.4b lives in k12w1-reading-k-8; sentence-role foundations also live in the existing ELA graphs.
    {
      "id": "ccss-ela.L.9-10.4b",
      "title": "Choose a useful form from a word family",
      "description": "I can move between related word forms to make a sentence say what I intend.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.4b"
        }
      ],
      "prerequisites": [],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-4b"
      ],
      "evidenceStatements": [
        "With a related noun, verb, and adjective and sentences requiring different grammatical roles, select a fitting form for each blank and identify the clue to its role.",
        "Given a base word and two derived forms, pair each form with its meaning and construct or select a sentence that shows the difference."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Reference-navigation prerequisite ccss-ela.8.L.4c lives in k12w1-reading-k-8, which this graph cannot reference.
    {
      "id": "ccss-ela.L.9-10.4c",
      "title": "Find the word details a task needs",
      "description": "I can choose a dictionary or subject reference that answers my question about a word.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.4c"
        }
      ],
      "prerequisites": [],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-4c"
      ],
      "evidenceStatements": [
        "For a task asking about a word's meaning, grammatical role, origin, or pronunciation, choose a suitable general or specialist reference and locate the requested field.",
        "Using supplied print and digital reference entries, match the context to the appropriate sense and read or select the pronunciation information without requiring a spoken performance."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.L.9-10.4d",
      "title": "Check a first guess about a word",
      "description": "I can keep or change a guessed meaning after checking another clue or a reference.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.4d"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4a",
        "ccss-ela.L.9-10.4c"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-4d"
      ],
      "evidenceStatements": [
        "Given a tentative gloss and the full passage, mark a confirming or conflicting clue and retain, narrow, or replace the gloss accordingly.",
        "Compare a context-based guess with a dictionary entry; select the applicable sense and show why a tempting alternative fails in this passage."
      ]
    },
    {
      "id": "ccss-ela.L.9-10.5",
      "title": "Connect figurative meaning and word relationships",
      "description": "I can show why a phrase works figuratively and why a near-synonym would change its effect.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.5a",
        "ccss-ela.L.9-10.5b"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-5"
      ],
      "evidenceStatements": [
        "In a short passage, distinguish a figurative expression from its literal reading and connect the intended meaning to the passage's situation.",
        "Build a small word-relationship map using a shared basic meaning and contrasting associations; choose a replacement and account for the resulting change in the passage."
      ]
    },
    {
      "id": "ccss-ela.L.9-10.5a",
      "title": "Unpack softened and contradictory expressions",
      "description": "I can uncover the message behind a softened or seemingly contradictory expression.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.5a"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4a"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-5a"
      ],
      "evidenceStatements": [
        "Given a passage containing a euphemism or oxymoron, match the expression to its intended sense and identify a nearby detail that supports that reading.",
        "Compare the original expression with a plain literal replacement and indicate how the change affects tact, emphasis, or tension in that particular passage."
      ]
    },
    {
      "id": "ccss-ela.L.9-10.5b",
      "title": "Choose between words with different associations",
      "description": "I can pick between words that name a similar thing but suggest a different attitude.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.5b"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4d"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-5b"
      ],
      "evidenceStatements": [
        "Given near-synonyms and a specified speaker, audience, and situation, select a fitting word and connect its connotation to the intended attitude.",
        "In a passage containing one of two near-synonyms, substitute the other and annotate what becomes more approving, critical, formal, or informal without claiming that the words are interchangeable."
      ]
    },
    {
      "id": "ccss-ela.L.9-10.6",
      "title": "Build a vocabulary record from reading",
      "description": "I can collect useful words from my reading and use them accurately in new messages.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.9-10.6"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4",
        "ccss-ela.L.9-10.5"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-9-10-6"
      ],
      "evidenceStatements": [
        "From an assigned academic or subject-specific passage, choose unfamiliar useful words, verify their meanings, and assemble a personal record with a context and source for each.",
        "Construct or select new sentences using a general academic word and a subject-specific word accurately; identify a misuse and revise it using the vocabulary record."
      ]
    },
    // Graph-local entry point: Informational-evidence prerequisite ccss-ela.8.RI.1 lives in k12w1-reading-k-8; ccss-ela.RL.9-10.1 provides a parallel literary application in the existing HS graph.
    {
      "id": "ccss-ela.RI.9-10.1",
      "title": "Back up a reading of nonfiction",
      "description": "I can support both a stated point and a reasonable conclusion with the passages that justify them.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.1"
        }
      ],
      "prerequisites": [],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-1"
      ],
      "evidenceStatements": [
        "Given a nonfiction passage and a claim about something it states directly, select strong, nonredundant supporting details and show how each relates to the claim.",
        "For an inference about the same passage, connect relevant details to the conclusion and reject a plausible quotation that does not actually support it."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.RI.9-10.10",
      "title": "Read extended nonfiction with evidence",
      "description": "I can follow demanding nonfiction and defend a reading with details from the whole piece.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.10"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.2",
        "ccss-ela.RI.9-10.5",
        "ccss-ela.L.9-10.4"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-10"
      ],
      "evidenceStatements": [
        "At the grade-10 endpoint, independently reconstruct the main argument and support an inference across a literary nonfiction work selected from the upper end of the 9–10 complexity range, using annotations, a linked-evidence map, or AAC; access tools must not supply the interpretation.",
        "When a difficult passage disrupts comprehension, independently select a vocabulary or structure strategy and show how the repaired reading fits the whole work, using accessible response tools without a time limit."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.2",
      "title": "Follow and condense a nonfiction main point",
      "description": "I can follow a nonfiction writer's main point as details are added and give a fair short account.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.2"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.1"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-2"
      ],
      "evidenceStatements": [
        "State or select a central idea and link details from multiple sections to how the idea becomes more precise or qualified.",
        "Assemble an accurate condensed account that preserves the main point and relevant qualifications while omitting personal judgments and minor examples."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.3",
      "title": "Map the steps of an explanation",
      "description": "I can show how one part of an explanation prepares me for the next.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.3"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.2"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-3"
      ],
      "evidenceStatements": [
        "Map the order in which a nonfiction passage introduces its ideas or events and label a meaningful connection between successive parts.",
        "Choose one transition or explanatory link and show how it develops an earlier idea or prepares a later one, citing both connected passages."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.4",
      "title": "Read the effect of a cluster of words",
      "description": "I can show how a cluster of words steers a nonfiction passage's message and mood.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.4"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.5",
        "ccss-ela.RI.9-10.1"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-4"
      ],
      "evidenceStatements": [
        "For figurative, connotative, or technical language in a nonfiction passage, select context-appropriate meanings and identify the textual clues that rule out alternatives.",
        "Group several related word choices and connect their combined effect to the passage's tone or message, including what changes under a neutral rewording."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.5",
      "title": "Find the job of a sentence or section",
      "description": "I can account for the job a sentence or section does in a nonfiction writer's case.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.3"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-5"
      ],
      "evidenceStatements": [
        "Place a selected sentence, paragraph, or section within the larger argument or explanation and identify whether it introduces, qualifies, supports, or develops a particular idea.",
        "Use a removal or relocation comparison to show what connection would be lost or altered, grounding the answer in the neighboring text."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.7",
      "title": "Compare written and audiovisual accounts",
      "description": "I can compare what I learn from a written account and a version made with pictures or sound.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.7"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.2"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-7"
      ],
      "evidenceStatements": [
        "Given written and audiovisual accounts of the same subject, assemble a comparison of details each emphasizes, citing text locations and observable media features.",
        "Identify information foregrounded in one account but reduced or absent in the other and connect the difference to the audience's likely understanding without assuming the accounts make identical claims."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.8.verification",
      "title": "Check claims and misleading argument moves",
      "description": "I can separate an argument's checkable claims from its reasoning and test them against the available record.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.8"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.1",
        "ccss-ela.RI.9-10.5"
      ],
      "subDomain": "argument-rhetoric",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-8"
      ],
      "evidenceStatements": [
        "With an argument and supplied reliable reference material, classify factual claims as supported, contradicted, or unresolved; attach the specific reference that warrants each decision.",
        "Identify an irrelevant piece of evidence or a clearly demonstrated reasoning error, such as a false choice, and show how correcting it affects the claim rather than merely attaching a fallacy label."
      ]
    },
    {
      "id": "ccss-ela.RI.9-10.9",
      "title": "Connect influential U.S. texts through a shared issue",
      "description": "I can connect two influential U.S. texts through a shared issue and the different answers they give.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.9-10.9"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.2",
        "ccss-ela.RI.9-10.5"
      ],
      "subDomain": "argument-rhetoric",
      "universeRefs": [
        "u.reading.ccss-ela.ri-9-10-9"
      ],
      "evidenceStatements": [
        "For two historically and literarily significant U.S. documents supplied with context notes, identify a shared concept and support a difference in its treatment with evidence from both.",
        "Connect the documents' purposes or audiences to that difference, separating facts supplied by the context notes from interpretations of the language."
      ]
    },
    {
      "id": "ccss-ela.RL.9-10.10",
      "title": "Read complex stories, plays, and poems",
      "description": "I can make sense of a high-school story, poem, or play and show where my reading comes from.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.10"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.2.development",
        "ccss-ela.RL.9-10.5",
        "ccss-ela.L.9-10.4"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-10"
      ],
      "evidenceStatements": [
        "At the grade-10 endpoint, independently reconstruct important events and support an inference across a story from the upper end of the 9–10 complexity range through an evidence-linked sequence, annotations, or AAC; access tools must not supply the interpretation.",
        "For a play near the upper end of that range, independently connect dialogue and stage directions to a character's situation and a supported interpretation using a scene map, selected evidence, or AAC at the learner's own pace.",
        "For a poem near the upper end of that range, independently assemble a coherent reading of its speaker, imagery, or movement from selected phrases, using annotations or AAC without a time limit."
      ]
    },
    {
      "id": "ccss-ela.RL.9-10.2.development",
      "title": "Trace the growth of a literary theme",
      "description": "I can follow a theme from its first clues to the later details that give it more meaning.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.2"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.3",
        "ccss-ela.RL.9-10.5"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-2"
      ],
      "evidenceStatements": [
        "Select details from the beginning, middle, and end of a literary work and connect each to a change or refinement in a defensible theme statement.",
        "Compare an early theme statement with a revised one after a later scene and use evidence to show why the revision is warranted."
      ]
    },
    // Graph-local entry point: Character-analysis prerequisite ccss-ela.8.RL.3 lives in k12w1-reading-k-8; ccss-ela.RL.9-10.1 and ccss-ela.RL.9-10.2 provide evidence and theme foundations in the existing HS graph.
    {
      "id": "ccss-ela.RL.9-10.3",
      "title": "Follow a character's competing motives",
      "description": "I can follow a character's conflicting wants and connect their choices to what happens next.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.3"
        }
      ],
      "prerequisites": [],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-3"
      ],
      "evidenceStatements": [
        "Using passages from two points in a story, mark evidence for competing motives and connect a change in the character's decisions to a later event.",
        "For an interaction between two characters, connect specific dialogue or actions to both a plot consequence and an emerging thematic concern, using a diagram, selected quotations, or AAC."
      ],
      "entryPoint": true
    },
    {
      "id": "ccss-ela.RL.9-10.5",
      "title": "Notice when a story releases information",
      "description": "I can show how moving a scene or revealing it later changes a reader's expectations.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.3"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-5"
      ],
      "evidenceStatements": [
        "Arrange a story's events in chronological order beside their narrated order, identify a flashback or delayed disclosure, and connect it to information the reader has at that moment.",
        "For a passage that speeds through or slows down an event, mark the structural choice and support a claim about tension, mystery, or surprise with a detail from the passage."
      ]
    },
    {
      "id": "ccss-ela.RL.9-10.6",
      "title": "Read a perspective in its own context",
      "description": "I can draw on several world-literature works to explain one character's or narrator's experience in its own context.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.6"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.3"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-6"
      ],
      "evidenceStatements": [
        "For a verified non-U.S. literary work and an accurate context note, identify whose perspective is represented and pair two textual details with that perspective through an annotated passage, selected evidence, or AAC.",
        "Use a scene or interaction to describe a particular cultural experience in the work while distinguishing the character's experience from an unsupported claim about an entire culture.",
        "Draw on at least two additional previously read world-literature works to qualify an interpretation of the focal work through a source-labeled comparison map or AAC; distinguish the works' particular contexts from culture-wide claims."
      ]
    },
    {
      "id": "ccss-ela.RL.9-10.7",
      "title": "Compare two artistic treatments of a scene",
      "description": "I can put two artistic versions of one scene side by side and show what changes for the audience.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.7"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.5"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-7"
      ],
      "evidenceStatements": [
        "Given a literary scene and a visual or performed treatment, identify a shared element and an emphasis or omission, citing a feature from each medium.",
        "Connect a difference in image, sound, gesture, or narration to what a reader or viewer learns about the scene; support the comparison with observable details."
      ]
    },
    {
      "id": "ccss-ela.RL.9-10.9",
      "title": "Recognize a later work's use of an earlier source",
      "description": "I can spot what a later story keeps, changes, or challenges from an earlier source.",
      "subject": "ela",
      "gradeBand": "9",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.9-10.9"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.7"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-9-10-9"
      ],
      "evidenceStatements": [
        "With an earlier source passage and a later literary work, pair specific borrowed characters, situations, or motifs rather than relying on a merely shared topic.",
        "Identify a transformation of one borrowed element and connect it to a supported difference in the later work's meaning or effect."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.4",
      "title": "Choose and combine vocabulary strategies independently",
      "description": "I can decide which clues or references to combine when a difficult text leaves a word unclear.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.4"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.4a",
        "ccss-ela.L.11-12.4b",
        "ccss-ela.L.11-12.4c",
        "ccss-ela.L.11-12.4d"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-4"
      ],
      "evidenceStatements": [
        "For unfamiliar terms in a complex disciplinary passage, select an efficient combination of context, related forms, and reference evidence without a strategy prompt, then defend context-fitting meanings.",
        "Identify a case where one strategy is insufficient, use a second source of evidence, and document a justified revision or a remaining ambiguity."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.4a",
      "title": "Resolve a term across a demanding passage",
      "description": "I can narrow an unfamiliar term's meaning by following the different jobs it does across a demanding passage.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.4a"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4a",
        "ccss-ela.RI.9-10.5"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-4a"
      ],
      "evidenceStatements": [
        "In a complex passage where a word has more than one possible sense, combine sentence-role clues with evidence from another sentence to select a contextually defensible meaning.",
        "Compare the same term in two parts of the passage and indicate whether its sense remains stable or shifts, supporting the decision with the surrounding language."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.4b",
      "title": "Reshape a word for a precise purpose",
      "description": "I can reshape a technical word into the form a new sentence needs while keeping my intended point.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.4b"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4b",
        "ccss-ela.L.9-10.6"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-4b"
      ],
      "evidenceStatements": [
        "Given related technical nouns, verbs, and adjectives, revise or assemble a sentence with a grammatically fitting form and show how the change affects meaning or emphasis.",
        "For an unfamiliar derived form, use its relationship to a known form to propose a meaning and grammatical role, then check that proposal in the supplied context."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.4c",
      "title": "Choose references for precise word use",
      "description": "I can compare reference entries to resolve the exact word detail my reading or writing requires.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.4c"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.4c",
        "ccss-ela.L.9-10.6"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-4c"
      ],
      "evidenceStatements": [
        "For a disciplinary term, choose between a general dictionary and a specialist reference, locate the needed sense or usage, and justify why that entry fits the task.",
        "Use supplied print and digital entries to resolve a question about pronunciation, grammatical role, origin, or established usage; communicate the information through notation, selection, text, sign, or AAC."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.4d",
      "title": "Reconsider a provisional glossary note",
      "description": "I can revise a provisional word meaning when a stronger clue or reference shows that it is too broad or too narrow.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.4d"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.4a",
        "ccss-ela.L.11-12.4c"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-4d"
      ],
      "evidenceStatements": [
        "Compare an initial gloss with a later passage and an appropriate reference, identify a conflict or missing qualification, and write or assemble a better-fitting gloss.",
        "When the evidence supports more than one reading, distinguish what has been verified from what remains uncertain instead of selecting a dictionary sense solely because it appears first."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.5",
      "title": "Defend a nuanced reading of language",
      "description": "I can defend a reading of a word or image while accounting for another meaning a reader might notice.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.5a",
        "ccss-ela.L.11-12.5b"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-5"
      ],
      "evidenceStatements": [
        "For a passage with figurative or layered language, connect a defensible interpretation to specific textual clues and distinguish it from an unsupported literal or alternative reading.",
        "Use a comparison of related words to show how a subtle change would affect the passage's stance or implication, making both the shared meaning and the distinction explicit."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.5a",
      "title": "Read exaggeration and apparent contradiction",
      "description": "I can unpack an exaggeration or apparent contradiction and show why the writer put it there.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.5a"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.5a",
        "ccss-ela.L.11-12.4a"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-5a"
      ],
      "evidenceStatements": [
        "For hyperbole or paradox in a complex passage, distinguish a literal reading from a defensible intended meaning using clues from the surrounding text.",
        "Compare the original expression with a literal restatement and connect the difference to the passage's argument, emotional force, or thematic tension."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.5b",
      "title": "Weigh a precise word choice",
      "description": "I can defend a word choice that preserves a complex passage's register and implication.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.5b"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.9-10.5b",
        "ccss-ela.L.11-12.4c"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-5b"
      ],
      "evidenceStatements": [
        "Compare near-synonyms with similar basic meanings in a supplied disciplinary or literary context, distinguishing connotation, register, or degree of certainty.",
        "Select a replacement under a stated audience and purpose constraint and explain through annotations or response selections why another plausible choice would change the implication."
      ]
    },
    {
      "id": "ccss-ela.L.11-12.6",
      "title": "Build the language needed for an unfamiliar task",
      "description": "I can choose and use the specialist language needed for an unfamiliar academic or workplace task.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "L.11-12.6"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.4",
        "ccss-ela.L.11-12.5"
      ],
      "subDomain": "vocabulary",
      "universeRefs": [
        "u.reading.ccss-ela.l-11-12-6"
      ],
      "evidenceStatements": [
        "For an unfamiliar academic or career-related task, independently identify gaps in needed vocabulary, consult appropriate resources, and assemble a verified vocabulary record.",
        "Produce or select a new explanation that uses general academic and disciplinary terms precisely, then repair a misuse by referring to context and an appropriate source."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.1",
      "title": "Find the limits of a nonfiction claim",
      "description": "I can show which conclusions a nonfiction source supports and where its record runs out.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.1"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.1",
        "ccss-ela.RI.9-10.8.verification"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-1"
      ],
      "evidenceStatements": [
        "For a complex nonfiction text, build a supported reading of an explicit assertion and an inference using strong evidence from multiple locations.",
        "Identify a conclusion that the text leaves uncertain, distinguish missing evidence from contradictory evidence, and state what additional information would resolve the uncertainty."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.10",
      "title": "Resolve tensions while reading demanding nonfiction",
      "description": "I can build a reading of demanding nonfiction that accounts for tensions across its sections.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.10"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.2",
        "ccss-ela.RI.11-12.4",
        "ccss-ela.RI.11-12.5"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-10"
      ],
      "evidenceStatements": [
        "At the grade-12 endpoint, independently assemble a coherent account of a literary nonfiction work selected from the upper end of the 11–college-readiness range, retaining relationships among its central ideas through an annotated outline, text, or AAC; access tools must not supply the interpretation.",
        "Resolve or qualify an apparent tension between sections through an independently selected vocabulary or structural strategy and linked textual evidence, with accessible response tools and no time limit."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.2",
      "title": "Keep interacting ideas in a concise account",
      "description": "I can connect the main threads in a nonfiction piece and condense it without losing how they interact.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.2"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.1",
        "ccss-ela.RI.9-10.2"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-2"
      ],
      "evidenceStatements": [
        "Identify at least two defensible central ideas and map where the text makes them reinforce, qualify, or complicate one another.",
        "Assemble an objective summary that retains that relationship and the necessary qualifications, rejecting a summary that merely lists unrelated topics."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.3",
      "title": "Justify the links in a complex explanation",
      "description": "I can map a complicated explanation and justify the links among its people, ideas, and events.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.3"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.2",
        "ccss-ela.RI.9-10.3"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-3"
      ],
      "evidenceStatements": [
        "Create an annotated relationship map for a complex nonfiction passage, distinguishing chronological, causal, and conceptual links when the text warrants them.",
        "Trace how one individual, idea, or event affects the development of another and use textual evidence to avoid treating sequence alone as proof of causation."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.4",
      "title": "Revise a glossary as a text adds qualifications",
      "description": "I can revise a glossary note as a writer adds qualifications to an important term.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.4"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.4",
        "ccss-ela.RI.11-12.1"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-4"
      ],
      "evidenceStatements": [
        "Track a key term through several points in a nonfiction text and revise its working definition to reflect added distinctions, including a figurative, connotative, or technical sense when present.",
        "Compare early and late uses of the term and show how a retained, narrowed, or expanded meaning contributes to the text's developing argument or explanation."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.5",
      "title": "Test how an argument's arrangement works",
      "description": "I can test whether a nonfiction piece's arrangement helps a reader follow it and weigh its case.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.3",
        "ccss-ela.RI.9-10.5"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-5"
      ],
      "evidenceStatements": [
        "Evaluate the arrangement of a complex explanation or argument against clarity, persuasiveness, and engagement, supporting each relevant judgment with a structural feature.",
        "Propose a justified relocation, division, or connection between sections and describe the likely effect on the text's line of reasoning, distinguishing a proposed effect from an observed reader outcome."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.6",
      "title": "Account for the force of a nonfiction passage",
      "description": "I can connect a nonfiction passage's force to its message and the way it addresses its audience.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.6"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.4",
        "ccss-ela.RI.11-12.5"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-6"
      ],
      "evidenceStatements": [
        "Infer a defensible point of view or purpose and connect selected rhetorical choices in a complex passage to the audience it addresses.",
        "Use evidence from both style and content to explain the passage's persuasive, expressive, or aesthetic force, comparing a justified alternative reading when appropriate."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.7.evaluation",
      "title": "Weigh sources before combining their information",
      "description": "I can weigh sources in different forms before using them to settle a question.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.7"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.11-12.1",
        "ccss-ela.RI.9-10.7"
      ],
      "subDomain": "informational-text",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-7"
      ],
      "evidenceStatements": [
        "For a question or problem and sources in text, numerical, visual, or audio formats, assess relevance and evidentiary limits before selecting what to use.",
        "Compare conflicting information across formats, decide what can be combined, and mark any unresolved difference or missing support instead of treating repetition as corroboration."
      ]
    },
    {
      "id": "ccss-ela.RI.11-12.9",
      "title": "Read foundational documents in historical context",
      "description": "I can connect a foundational U.S. document's language to its historical purpose and audience.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RI.11-12.9"
        }
      ],
      "prerequisites": [
        "ccss-ela.RI.9-10.9",
        "ccss-ela.RI.11-12.6"
      ],
      "subDomain": "argument-rhetoric",
      "universeRefs": [
        "u.reading.ccss-ela.ri-11-12-9"
      ],
      "evidenceStatements": [
        "With foundational U.S. documents from the seventeenth, eighteenth, and nineteenth centuries and verified context notes, connect a theme and purpose in each to a specific textual feature.",
        "Build a comparison of rhetorical choices across two of the documents, distinguishing textual evidence and supplied historical facts from a present-day interpretation.",
        "Across the Declaration of Independence, the Constitution's Preamble, the Bill of Rights, and Lincoln's Second Inaugural Address, record for each a text-supported theme, historical purpose, and rhetorical choice using an annotated evidence grid or AAC."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.1",
      "title": "Distinguish a supported reading from an open question",
      "description": "I can build a defensible reading of a difficult passage while marking what its evidence cannot settle.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.1"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.2.development",
        "ccss-ela.RL.9-10.6"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-1"
      ],
      "evidenceStatements": [
        "For a complex literary passage, connect strong evidence from more than one location to an explicit meaning and to an inference, showing the reasoning between detail and conclusion.",
        "Compare two plausible interpretations, identify the evidence supporting each, and specify an uncertainty the text leaves unresolved rather than claiming one reading is proved."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.10",
      "title": "Sustain a reading across complex literary forms",
      "description": "I can sustain and revise an interpretation across a complex story, poem, or play while keeping track of ambiguity.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.10"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.11-12.1",
        "ccss-ela.RL.11-12.4",
        "ccss-ela.RL.11-12.5.whole"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-10"
      ],
      "evidenceStatements": [
        "At the grade-12 endpoint, independently support and revise an interpretation of a story selected from the upper end of the 11–college-readiness range when a later passage qualifies it, using linked quotations, annotations, or AAC; access tools must not supply the interpretation.",
        "For a play near the upper end of that range, independently integrate dialogue, action, and structure in a defensible interpretation while marking an unresolved question through an annotated scene map or AAC at the learner's own pace.",
        "For a poem near the upper end of that range, independently connect language and form to a reading that accounts for ambiguous passages using selected evidence, annotations, or AAC without a time limit."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.2.summary",
      "title": "Condense a story without flattening its themes",
      "description": "I can give a fair account of a complex literary work while preserving the tensions between its themes.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.2"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.11-12.1",
        "ccss-ela.RL.9-10.2.development"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-2"
      ],
      "evidenceStatements": [
        "Assemble an objective summary that preserves the work's significant content and the interaction between two defensible themes without adding personal approval or disapproval, using text, arranged summary elements, or AAC.",
        "Compare two proposed summaries and identify where one omits, distorts, or overstates the thematic relationship, using details from the work."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.3",
      "title": "Connect storytelling choices across the work",
      "description": "I can show how a storyteller's decisions reshape the links among character, setting, and action.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.3"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.11-12.1",
        "ccss-ela.RL.9-10.5"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-3"
      ],
      "evidenceStatements": [
        "Trace a specific choice about setting, event order, or characterization through its effects on at least two other elements of a story or drama, citing the relevant passages.",
        "Compare the actual choice with a plausible alternative and explain what relationship or interpretation would change, clearly separating the text's facts from the counterfactual."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.4",
      "title": "Work through layered or unexpected language",
      "description": "I can work through language that carries more than one meaning and trace what it adds to a passage.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.4"
        }
      ],
      "prerequisites": [
        "ccss-ela.L.11-12.5",
        "ccss-ela.RL.11-12.1"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-4"
      ],
      "evidenceStatements": [
        "For an ambiguous word or fresh image in a complex literary passage, identify supported senses or associations and tie them to the surrounding language.",
        "Connect a pattern of diction or imagery to a change in meaning or tone across the passage, showing why a literal or commonplace replacement loses part of the effect.",
        "Using a passage by Shakespeare and a passage by another author, connect an ambiguous expression or striking image in each to a context-supported effect through linked quotations, an annotated contrast, or AAC."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.5.whole",
      "title": "Connect a work's parts to its overall shape",
      "description": "I can connect an opening, a turning point, and an ending to the shape and meaning of the whole work.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.5"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.11-12.3",
        "ccss-ela.RL.9-10.5"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-5"
      ],
      "evidenceStatements": [
        "Choose structural decisions from different parts of a literary work and show how their relationship supports an interpretation of its overall meaning or aesthetic effect.",
        "Compare the actual ending or resolution with a supplied alternative and account for the change to the whole work rather than describing only momentary suspense."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.6",
      "title": "Read beyond a narrator's literal words",
      "description": "I can tell when a narrator's literal words and intended message pull in different directions.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.6"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.11-12.1",
        "ccss-ela.L.11-12.5a"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-6"
      ],
      "evidenceStatements": [
        "For a passage using irony, sarcasm, satire, or understatement, pair the literal statement with a context-supported intended meaning and identify the clue that separates them.",
        "Connect the gap between stated and intended meaning to the narrator's or character's perspective, allowing a qualified answer when the text leaves more than one reading plausible."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.7",
      "title": "Judge competing readings in performance or adaptation",
      "description": "I can judge competing adaptations by showing how each reading fits the source.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.7"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.7",
        "ccss-ela.RL.11-12.6"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-7"
      ],
      "evidenceStatements": [
        "Compare two interpretations of the same story, drama, or poem and link distinct performance or adaptation choices to particular details in the source.",
        "Defend a judgment about each interpretation's support in the source, recognizing a defensible alternative without reducing the comparison to personal preference or simple fidelity.",
        "Across a Shakespeare play and a play by an American dramatist, compare two interpretations of each, tying their differences to the respective scripts through labeled excerpts, an accessible comparison grid, or AAC."
      ]
    },
    {
      "id": "ccss-ela.RL.11-12.9",
      "title": "Compare shared concerns across American literary periods",
      "description": "I can compare how American writers from earlier periods develop a shared concern.",
      "subject": "ela",
      "gradeBand": "11",
      "frameworkRefs": [
        {
          "framework": "CCSS-ELA",
          "code": "RL.11-12.9"
        }
      ],
      "prerequisites": [
        "ccss-ela.RL.9-10.9",
        "ccss-ela.RL.11-12.1"
      ],
      "subDomain": "literature",
      "universeRefs": [
        "u.reading.ccss-ela.rl-11-12-9"
      ],
      "evidenceStatements": [
        "Using excerpts identified as eighteenth-, nineteenth-, and early-twentieth-century American literature, connect a shared thematic concern to evidence from each and identify a distinct treatment.",
        "Choose two foundational American works from the same documented period and compare their treatment of a shared concern through linked passages, annotations, or AAC; keep author-specific findings separate from claims about every writer in that period."
      ]
    },
  ],
};
