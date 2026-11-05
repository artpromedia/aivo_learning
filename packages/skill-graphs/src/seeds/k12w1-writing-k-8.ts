import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — writing universe expansion graph (K-8).
 *
 * New DRAFT skills for every writing universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-writing.json), authored
 * against data/k12-universe/writing.json per
 * docs/curriculum/k12-2/CONVENTIONS.md. One file spans the whole K-8
 * wave so cross-grade prerequisites stay within one graph
 * (validateGraph rejects cross-graph references). Grades are authored
 * in ascending order.
 *
 * Registered as an EMPTY skeleton by the integrating session so the
 * per-subject authoring slices never have to edit src/index.ts;
 * the subject slice fills in the skills.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1WritingK8: SkillGraph = {
  id: "k12w1-writing-k-8",
  title: "Writing — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/writing.json",
  framework: "CCSS-ELA",
  subject: "writing",
  gradeBand: "K",
  status: "draft",
  skills: [
    // ---- Kindergarten ----
    // Handwriting & transcription (Aivo-scope: no CCSS code exists for
    // these; frameworkRefs stay empty by design).
    {
      id: "aivo.writing.K.three-finger-grip",
      title: "Hold a writing tool with a steady grip",
      description:
        "I can hold my pencil or crayon with three fingers and keep my paper still with my other hand.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.three-finger-grip"],
      evidenceStatements: [
        "Picks up a pencil, crayon, or stylus with a three-finger (tripod) grip and keeps the grip while making marks or tracing a line",
        "Steadies the paper or tablet with the helping hand while the writing hand moves",
        "Where a tripod grip is not accessible, uses an adapted grip aid or tool position that keeps strokes controlled",
      ],
      // Entry point: opens the handwriting-transcription strand.
      entryPoint: true,
    },
    {
      id: "aivo.writing.K.copy-letters-top-down",
      title: "Copy letters starting at the top",
      description: "I can look at a letter and copy it, starting my lines at the top.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.three-finger-grip"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.copy-letters-top-down"],
      evidenceStatements: [
        "Copies familiar uppercase and lowercase letters from a model closely enough that an adult can name each one",
        "Starts most letter strokes at the top and pulls downward, on paper or a tablet",
        "Where handwriting is not accessible, selects or assembles the matching letter form, then traces its stroke path with a finger or stylus",
      ],
    },
    {
      id: "aivo.writing.K.print-first-name",
      title: "Write your first name",
      description:
        "I can write my first name so others can read it, with a capital only at the start.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.print-first-name"],
      evidenceStatements: [
        "Prints their first name without a model, readable to an adult, with a capital first letter and lowercase letters after it",
        "Where unaided printing is not yet accessible, builds the name in order with letter tiles or stamps and then writes or traces it",
      ],
    },
    {
      id: "aivo.writing.K.type-own-name",
      title: "Type your name one letter at a time",
      description: "I can find the letters of my name on a keyboard and press them in order.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.type-own-name"],
      evidenceStatements: [
        "Finds and presses or selects the letters of their first name in order on a keyboard or AAC letter board",
        "Checks the screen and tells or shows whether the typed name matches their own name",
      ],
      // Graph-local entry point: the true prerequisite (recognizing and
      // naming letters) lives in the attested ELA reading graphs, which
      // this graph cannot reference.
      entryPoint: true,
    },

    // Sentence construction — L.K.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.K.L.1b",
      title: "Use everyday naming and action words",
      description: "I can use naming words and action words when I talk about pictures and things.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1b" }],
      prerequisites: [],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1b"],
      evidenceStatements: [
        "Names people, places, or things in a picture with everyday nouns, by speech, sign, or AAC",
        "Says or selects the action word that tells what someone in a picture is doing",
      ],
      // Graph-local entry point: the true prerequisite (oral vocabulary
      // foundations) lives in the attested ELA and speech graphs.
      entryPoint: true,
    },
    {
      id: "ccss-writing.K.L.1c",
      title: "Make naming words mean more than one",
      description: "I can change a naming word to tell about more than one, like cat and cats.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1c" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1c"],
      evidenceStatements: [
        "Shown one object and then several, says, signs, or selects the singular and plural forms, adding /s/ or /es/",
        "Sorts picture cards into one and more-than-one groups and gives each group's word form",
      ],
    },
    {
      id: "ccss-writing.K.L.1d",
      title: "Ask with question words",
      description: "I can use words like who, what, and where to ask about things I want to know.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1d" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1d"],
      evidenceStatements: [
        "Asks or assembles a question using who, what, where, when, why, or how about a picture or story",
        "Responds to another person's question word with the right kind of answer, such as a person for who and a place for where",
      ],
    },
    {
      id: "ccss-writing.K.L.1e",
      title: "Use little position words",
      description: "I can use words like in, on, and off to tell where things are or where they go.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1e" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1e"],
      evidenceStatements: [
        "Follows and gives directions that use common prepositions, such as putting a block in, on, or under a cup",
        "Says or selects the preposition that matches a shown position or movement",
      ],
    },
    {
      id: "ccss-writing.K.L.1f",
      title: "Say whole sentences and stretch them",
      description: "I can say a whole sentence and then make it longer by adding more.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1f" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1f"],
      evidenceStatements: [
        "Produces a complete sentence about a shared activity by speech, sign, or AAC, or assembles one from word cards",
        "Expands their own sentence when asked to tell more, adding where, when, or what kind",
      ],
    },
    {
      id: "ccss-writing.K.L.1a",
      title: "Print many letters",
      description: "I can print many of the letters I know, big and small.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1a" }],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1a"],
      evidenceStatements: [
        "Prints many uppercase and lowercase letters legibly, with a model nearby if needed",
        "Where printing is not accessible, forms letters another way, such as arranging magnetic letters and tracing each shape",
      ],
    },
    {
      id: "ccss-writing.K.L.1",
      title: "Put your words together the right way",
      description: "I can put my words together the right way when I speak or write my ideas.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1" }],
      prerequisites: ["ccss-writing.K.L.1a", "ccss-writing.K.L.1c", "ccss-writing.K.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1"],
      evidenceStatements: [
        "While telling or dictating about a picture, uses plurals, question words, or position words correctly inside complete sentences",
        "Picks the version of a short sentence that sounds right, such as 'the dogs run' over 'the dogs runs'",
      ],
    },

    // Sentence construction — L.K.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.K.L.2a",
      title: "Start sentences with a capital",
      description:
        "I can begin a sentence with a capital letter and write I as a capital every time.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2a" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2a"],
      evidenceStatements: [
        "When writing or assembling a sentence, uses a capital letter for the first word and for the word I",
        "Points to the letter that should be a capital in a sentence shown in all lowercase",
      ],
    },
    {
      id: "ccss-writing.K.L.2b",
      title: "Name the stop marks",
      description: "I can point to a period, question mark, or exclamation point and say its name.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2b" }],
      prerequisites: ["ccss-writing.K.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2b"],
      evidenceStatements: [
        "Points to or selects the period, the question mark, and the exclamation point when each is named",
        "Names or signs the end mark found at the end of a sentence in a familiar book",
      ],
    },
    {
      id: "ccss-writing.K.L.2c",
      title: "Write the letter for a sound",
      description: "I can hear a sound and write or pick the letter that makes it.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2c" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2c"],
      evidenceStatements: [
        "Writes or selects the letter for most consonant sounds when the sound is said aloud",
        "Writes or selects a letter for the short vowel sound heard in the middle of a spoken word such as 'cat'",
      ],
    },
    {
      id: "ccss-writing.K.L.2d",
      title: "Spell it the way it sounds",
      description: "I can write a simple word by listening to its sounds one at a time.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2d" }],
      prerequisites: ["ccss-writing.K.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2d"],
      evidenceStatements: [
        "Breaks a spoken consonant-vowel-consonant word into sounds and writes or assembles a letter for each sound in order",
        "Reads back their own sound spelling so a listener can tell what word was meant",
      ],
    },
    {
      id: "ccss-writing.K.L.2",
      title: "Use writing rules in your own work",
      description:
        "I can use capitals, stop marks, and sound spelling when I make my own writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2" }],
      prerequisites: ["ccss-writing.K.L.2a", "ccss-writing.K.L.2b", "ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2"],
      evidenceStatements: [
        "In a dictated, assembled, or handwritten sentence of their own, starts with a capital, spells simple words by sound, and adds an end mark chosen from a set",
        "Points to one place in a shared sentence where a writing rule was followed",
      ],
    },

    // Composing, revising, research — W.K codes without an existing skill.
    {
      id: "ccss-writing.K.W.2",
      title: "Teach about a topic with pictures and words",
      description:
        "I can pick a topic I know and use drawing, telling, or writing to share facts about it.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.2" }],
      prerequisites: [],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-k-2"],
      evidenceStatements: [
        "Produces a piece about a familiar topic by drawing, dictating, writing, or assembling picture-and-word cards, and names the topic",
        "Includes at least one true piece of information about the topic and shares the piece with someone",
      ],
      // Graph-local entry point: the sibling K composing skills (W.K.1,
      // W.K.3) live in the attested ccss-writing-k-8 and ccss-ela-k
      // graphs, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-writing.K.W.5",
      title: "Make your writing stronger with help",
      description: "I can listen to questions about my writing and add a detail that makes it better.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.5" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-k-5"],
      evidenceStatements: [
        "After a peer or adult asks a question about their piece, adds a detail by drawing, dictating, writing, or selecting",
        "Tells, signs, or shows which part of the piece the new detail made clearer",
      ],
    },
    {
      id: "ccss-writing.K.W.6",
      title: "Explore digital tools for writing",
      description:
        "I can try tools on a tablet or computer to help make and share a piece of writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.6" }],
      prerequisites: ["ccss-writing.K.W.2", "aivo.writing.K.type-own-name"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-k-6"],
      evidenceStatements: [
        "With adult support, adds letters, words, or pictures to a piece using a keyboard, touchscreen, or speech-to-text",
        "Helps publish the piece, such as printing it or adding it to a class collection, and shows it to someone",
      ],
    },
    {
      id: "ccss-writing.K.W.7",
      title: "Explore one topic together and write about it",
      description:
        "I can work with my class to learn about one topic and add my part to our writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.7" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-k-7"],
      evidenceStatements: [
        "During a shared project, contributes an idea, drawing, dictated sentence, or assembled caption about the group's topic",
        "Tells or shows one thing the group learned from the books or sources explored together",
      ],
    },
    {
      id: "ccss-writing.K.W.8",
      title: "Answer a question with what you know or find",
      description:
        "I can think about what I did or look at a source we read to answer a question.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.8" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-k-8"],
      evidenceStatements: [
        "Answers a question by drawing, dictating, writing, or selecting, from what they remember doing or seeing",
        "With support, finds the answer in a provided book, picture, or chart and shows where it was found",
      ],
    },

    // ---- Grade 1 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.1.space-between-words",
      title: "Leave spaces between words",
      description: "I can write a sentence with a clear space between each word.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.print-first-name"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.space-between-words"],
      evidenceStatements: [
        "Writes or assembles a sentence of three or more words with a visible space between every pair of words, using a finger or spacer tool if helpful",
        "Finds the spot where a space is missing in a run-together sentence",
      ],
    },
    {
      id: "aivo.writing.1.fix-wrong-letter",
      title: "Fix just the letter that went wrong",
      description:
        "I can erase or backspace one wrong letter and write it again, without starting over.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.fix-wrong-letter"],
      evidenceStatements: [
        "On noticing a wrong letter, erases or backspaces only that letter and rewrites it, keeping the rest of the word",
        "Keeps working on the same piece after fixing a mistake, on paper or on a keyboard",
      ],
    },
    {
      id: "aivo.writing.1.type-short-words",
      title: "Type short words with spaces",
      description: "I can type little words letter by letter and press the space bar between them.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.type-own-name"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.type-short-words"],
      evidenceStatements: [
        "Types dictated two-to-four-letter words on a keyboard, pressing each letter in order",
        "Presses the space bar exactly once between words when typing a short phrase",
      ],
    },

    // Sentence construction — L.1.1 lettered parts. The parent standard's
    // existing skill (ccss-ela.1.L.1, "Use complete sentences") does not
    // teach these letters, so each gets its own skill (see the SME sheet's
    // parent-standard decisions).
    {
      id: "ccss-writing.1.L.1a",
      title: "Print the whole alphabet",
      description: "I can print every uppercase and lowercase letter so people can read them.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1a" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1a"],
      evidenceStatements: [
        "Prints all 26 uppercase and all 26 lowercase letters legibly when they are dictated in mixed order",
        "Where printing is not accessible, selects or arranges any asked-for letter and traces its form",
      ],
    },
    {
      id: "aivo.writing.1.print-letters-memory",
      title: "Print letters from memory, right on the lines",
      description:
        "I can print any letter without a model and put tall, small, and tail letters in the right spots.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["ccss-writing.1.L.1a"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.print-letters-memory"],
      evidenceStatements: [
        "Prints dictated uppercase and lowercase letters from memory, with no model in view",
        "Places tall letters like t, small letters like a, and tail letters like g correctly between the writing lines",
        "Where handwriting is not accessible, picks the correctly placed letter from examples and traces it",
      ],
    },
    {
      id: "ccss-writing.1.L.1b",
      title: "Use names, naming words, and owner words",
      description: "I can use naming words, special names like Rosa, and owner words like Rosa's.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1b" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1b"],
      evidenceStatements: [
        "Sorts words or pictures into everyday naming words and special names that need capitals",
        "Uses a possessive noun such as 'the cat's bowl' when telling or writing who owns something",
      ],
    },
    {
      id: "ccss-writing.1.L.1c",
      title: "Match the verb to one or many",
      description: "I can pick the verb that fits when my sentence is about one or about many.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1c" }],
      prerequisites: ["ccss-writing.K.L.1b", "ccss-writing.K.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1c"],
      evidenceStatements: [
        "Says or selects the matching verb form for singular and plural subjects, such as 'He hops' and 'We hop'",
        "Fixes a sentence in which the naming word and the verb do not match",
      ],
    },
    {
      id: "ccss-writing.1.L.1d",
      title: "Stand in for names with pronouns",
      description: "I can use words like I, me, they, and anyone in place of naming words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1d" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1d"],
      evidenceStatements: [
        "Replaces a repeated name across a pair of sentences with the right pronoun",
        "Uses personal, possessive, and indefinite pronouns correctly while telling or writing about an experience",
      ],
    },
    {
      id: "ccss-writing.1.L.1e",
      title: "Tell when it happened with your verb",
      description:
        "I can change a verb to show something already happened, is happening now, or will happen.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1e" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1e"],
      evidenceStatements: [
        "Says, signs, or selects the verb form matching a picture sequence of past, present, and future, such as walked, walks, will walk",
        "Uses a past, present, or future verb correctly in their own sentence about a real event",
      ],
    },
    {
      id: "ccss-writing.1.L.1f",
      title: "Add describing words",
      description: "I can use describing words to tell what kind, like the red ball or a loud bell.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1f" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1f"],
      evidenceStatements: [
        "Adds an adjective to a plain sentence to tell size, color, number, or feeling",
        "Chooses the adjective that matches a shown object from a set of describing words",
      ],
    },
    {
      id: "ccss-writing.1.L.1g",
      title: "Join ideas with connecting words",
      description: "I can join two ideas with words like and, but, so, or because.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1g" }],
      prerequisites: ["ccss-writing.K.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1g"],
      evidenceStatements: [
        "Combines two short sentences into one using and, but, or, so, or because",
        "Picks the connecting word that fits the meaning, such as 'because' for a reason",
      ],
    },
    {
      id: "ccss-writing.1.L.1h",
      title: "Pick the little pointer words",
      description: "I can use words like a, an, the, this, and that in front of naming words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1h" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1h"],
      evidenceStatements: [
        "Chooses a or an correctly before a given word, such as 'an apple' and 'a banana'",
        "Uses this, that, these, or those to point out near and far things while speaking, signing, or writing",
      ],
    },
    {
      id: "ccss-writing.1.L.1i",
      title: "Use position words that tell more",
      description: "I can use words like during, beyond, and toward to tell where and when.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1i" }],
      prerequisites: ["ccss-writing.K.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1i"],
      evidenceStatements: [
        "Acts out or illustrates phrases with less common prepositions such as 'toward the door' or 'during lunch'",
        "Completes a sentence by choosing the preposition that fits the picture or situation",
      ],
    },
    {
      id: "ccss-writing.1.L.1j",
      title: "Build and grow four kinds of sentences",
      description:
        "I can make sentences that tell, ask, command, or exclaim, and stretch them with joining words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1j" }],
      prerequisites: ["ccss-writing.K.L.1f", "ccss-writing.1.L.1g"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1j"],
      evidenceStatements: [
        "In response to a prompt, produces a complete telling, asking, commanding, or exclaiming sentence by speech, sign, AAC, or word cards",
        "Expands a simple sentence into a compound sentence with and, but, or so",
      ],
    },
    {
      // Scope remainder of the attested ccss-ela.1.L.1 ("Use complete
      // sentences"): the umbrella entry also requires the grade-1 word-form
      // conventions, which that skill does not teach (scope_conflict in the
      // SME sheet). Both skills list the umbrella entry.
      id: "ccss-writing.1.L.1",
      title: "Use grade-one grammar in your own sentences",
      description:
        "I can use the right word forms, like matching verbs and pronouns, when I write and talk.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1" }],
      prerequisites: ["ccss-writing.1.L.1c", "ccss-writing.1.L.1e", "ccss-writing.1.L.1j"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1"],
      evidenceStatements: [
        "While writing or dictating a few sentences, keeps nouns and verbs matched and verb tenses sensible",
        "Finds and fixes one grammar slip in their own sentence when it is read back",
      ],
    },

    // Sentence construction — L.1.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.1.L.2a",
      title: "Capitalize names and dates",
      description: "I can put capital letters on people's names and on days and months.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2a" }],
      prerequisites: ["ccss-writing.K.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2a"],
      evidenceStatements: [
        "Corrects a sentence so the names of people, days, and months start with capital letters",
        "Writes or assembles a date with its capital, such as 'Monday, May 4'",
      ],
    },
    {
      id: "ccss-writing.1.L.2b",
      title: "Choose the right stop mark",
      description: "I can end each sentence I write with the mark that fits it.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2b" }],
      prerequisites: ["ccss-writing.K.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2b"],
      evidenceStatements: [
        "Ends their own telling, asking, and exclaiming sentences with the matching end mark",
        "Selects the end mark for sentences read aloud in telling, asking, or excited voices",
      ],
    },
    {
      id: "ccss-writing.1.L.2c",
      title: "Put commas in dates and lists",
      description: "I can use commas when I write a date or list things one after another.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2c" }],
      prerequisites: ["ccss-writing.K.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2c"],
      evidenceStatements: [
        "Places commas correctly in a date and in a list of three single words",
        "Finds the missing comma in a short list sentence",
      ],
    },
    {
      id: "ccss-writing.1.L.2d",
      title: "Spell pattern words and tricky words right",
      description: "I can spell words that follow patterns I know, and tricky words like said.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2d" }],
      prerequisites: ["ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2d"],
      evidenceStatements: [
        "Spells dictated words that use taught patterns, such as consonant-vowel-consonant words and common word families, by writing, typing, or assembling",
        "Spells common irregular words such as 'said' and 'the' correctly in their own writing",
      ],
    },
    {
      id: "ccss-writing.1.L.2e",
      title: "Spell new words by their sounds",
      description: "I can use sounds and spelling rules I know to write words nobody taught me.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2e" }],
      prerequisites: ["ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2e"],
      evidenceStatements: [
        "Writes an untaught word so that every sound is shown by a sensible letter choice",
        "Reads back their invented spelling so a listener can recognize the intended word",
      ],
    },
    {
      id: "ccss-writing.1.L.2",
      title: "Follow the writing rules all through a piece",
      description:
        "I can keep my capitals, commas, stop marks, and spelling right in a whole piece of writing.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2" }],
      prerequisites: [
        "ccss-writing.1.L.2a",
        "ccss-writing.1.L.2b",
        "ccss-writing.1.L.2c",
        "ccss-writing.1.L.2d",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2"],
      evidenceStatements: [
        "In a self-produced piece of a few sentences, applies capitals for names and sentence starts, end marks, and taught spellings",
        "Checks a draft against a simple rules list and fixes at least one capital, punctuation, or spelling slip",
      ],
    },

    // Composing, revising, research — W.1 codes without an existing skill.
    {
      id: "ccss-writing.1.W.1",
      title: "Give your opinion with a reason",
      description: "I can name my topic, say what I think, give a reason why, and finish my piece.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.1" }],
      prerequisites: [],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-1-1"],
      evidenceStatements: [
        "Writes, dictates, or assembles an opinion piece that names the topic or book and states what they think",
        "Gives a reason for the opinion and adds a closing word or sentence",
      ],
      // Graph-local entry point: the true prerequisites (W.K.1 opinion
      // skills) live in the attested ccss-writing-k-8 and ccss-ela-k
      // graphs, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-writing.1.W.3",
      title: "Tell a story of what happened next",
      description:
        "I can write about two or more things that happened, in order, with words like first and then.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.3" }],
      prerequisites: [],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-1-3"],
      evidenceStatements: [
        "Writes, dictates, or assembles a short narrative that recounts at least two events in the order they happened",
        "Uses time-order words such as first, next, and then, and adds a detail and an ending",
      ],
      // Graph-local entry point: the true prerequisite (W.K.3 narrative
      // skill) lives in the attested ccss-writing-k-8 graph.
      entryPoint: true,
    },
    {
      id: "ccss-writing.1.W.6",
      title: "Make and share writing with digital tools",
      description: "I can use a tablet or computer to write a piece and share it with others.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.6" }],
      prerequisites: ["ccss-writing.K.W.6", "aivo.writing.1.type-short-words"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-1-6"],
      evidenceStatements: [
        "Produces a short piece of their own with a digital tool, typing, using speech-to-text, or arranging word tiles, with adult guidance",
        "Publishes the piece with support, such as saving, printing, or posting it to a class space, and shows a classmate",
      ],
    },
    {
      id: "ccss-writing.1.W.7",
      title: "Use books together to make a how-to",
      description: "I can work with others to learn from books and write the steps or facts we found.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.7" }],
      prerequisites: ["ccss-writing.K.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-1-7"],
      evidenceStatements: [
        "Contributes a step, fact, or illustration drawn from one of several shared sources to a group piece such as a set of instructions",
        "Tells or shows which book or source their contribution came from",
      ],
    },
    {
      id: "ccss-writing.1.W.8",
      title: "Collect answers and write them down",
      description:
        "I can find the answer to a question in what I remember or in a source, and write it myself.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.8" }],
      prerequisites: ["ccss-writing.K.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-1-8"],
      evidenceStatements: [
        "Answers a question with a written, typed, or assembled sentence drawn from their own experience",
        "Locates a fact in a provided source with support and records it in their own words",
      ],
    },
  ],
};
