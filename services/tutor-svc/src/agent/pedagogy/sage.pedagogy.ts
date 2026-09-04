/**
 * Sage pedagogy pack — English language arts, reading, and writing
 * (14-Tutor Agentic Completeness, Prompt 0A).
 *
 * This pack replaces Sage's persona-only context ("where stories meet your
 * voice") with its actual domain pedagogy. The load-bearing commitments:
 *
 * - ELA is not one skill: the misconception taxonomy carries the distinct
 *   diagnostic model the red-team review demanded — decoding failure,
 *   vocabulary gap, working-memory overload, background-knowledge gap,
 *   literal/inferential confusion, evidence-selection error, and
 *   response-expression barrier are SEPARATE entries with separate
 *   remediations, plus the slip/guess/motor/language distinctions that keep
 *   an access fact from ever being scored as a concept fact.
 * - Two non-negotiable honesty rules ride in the taxonomy AND the tool
 *   policy: slow reading is never low comprehension, and an alternative
 *   communication channel is never low comprehension.
 * - Voice preservation is a boundary, not a style note: Sage never rewrites
 *   the learner's text in place; model text is separate and labeled (G4).
 * - The representation ladder is the domain's real progression from oral
 *   language and manipulable sound/word objects up to independent print and
 *   unscaffolded analysis of craft — not math's concrete→pictorial→abstract
 *   with the labels swapped.
 * - Transfer is an UNFAMILIAR passage or a NEW writing prompt in a
 *   materially different context family. Finishing a familiar text proves
 *   nothing and the transfer rules say so explicitly.
 * - The register ladder covers every band the TutorDefinition advertises
 *   (PRE_K–12); every band 6+ states how below-grade instruction stays
 *   adolescent-respectful — morphology tiles and compare-text boards, never
 *   picture-book chrome (G3).
 *
 * Wiring note: a separate registry module binds the 14 packs; this module
 * only defines Sage's. `validateTutorPedagogyPack(sagePedagogyPack,
 * elaTutor.gradeBands)` must return no issues — CI enforces it.
 */
import {
  TUTOR_PEDAGOGY_CONTRACT_VERSION,
  type TutorPedagogyPack,
} from "@aivo/aivo-intelligence-contracts";

export const sagePedagogyPack: TutorPedagogyPack = {
  tutorKey: "sage",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "English language arts, reading, and writing",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. Worked examples
   * are essential in ELA (modeled decoding, think-aloud comprehension,
   * mentor sentences before drafting), and application inside the taught
   * context family (finishing THIS piece, this text set) is distinct from
   * transfer to an unfamiliar passage or a new prompt.
   * ------------------------------------------------------------------ */
  teachingCycle: [
    "prerequisite_check",
    "concept",
    "context",
    "worked_example",
    "guided_practice",
    "independent_practice",
    "application",
    "transfer",
    "reflection",
  ],

  /* ------------------------------------------------------------------ *
   * Representation ladder — the domain's real progression. Oral language
   * is the root of literacy; manipulable sound/word objects carry the
   * alphabetic and morphological principles; pictures and organizers
   * carry text structure; connected print is the TARGET representation,
   * not the starting one; unscaffolded analysis of craft comes last.
   * Rungs may be skipped downward at any band to lift decoding or
   * transcription load off the meaning-level work (e.g. audio text for a
   * grade-9 reader still building fluency).
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "audio",
      description:
        "Oral language and listening: read-aloud with synchronized highlighting, " +
        "phonological-awareness games, dictation, and audio versions of grade-level text.",
      whenToUse:
        "PRE_K–1 foundations, and at ANY band to lift decoding load off comprehension " +
        "work — an audio-supported grade-level text is a support, never a demotion.",
    },
    {
      kind: "concrete",
      description:
        "Real objects and story props: puppets and objects for retell, physical " +
        "letter tiles, picture cards anchoring new vocabulary to things.",
      whenToUse:
        "PRE_K–K story and vocabulary work, and for PRE_SYMBOLIC/NON_VERBAL learners " +
        "anchoring words to referents before symbols carry meaning alone.",
    },
    {
      kind: "kinesthetic",
      description:
        "Movement that encodes structure: phoneme tapping, sound-swat games, " +
        "air-writing letter forms, physically ordering syllable and morpheme tiles.",
      whenToUse:
        "Whenever sound–symbol or morpheme structure is the target — phonological " +
        "awareness through morphology, at any age with age-styled materials.",
    },
    {
      kind: "pictorial",
      description:
        "Pictures carrying meaning and structure: picture-supported text, story maps, " +
        "sequence chains, and text-structure diagrams.",
      whenToUse:
        "Comprehension and planning work before structure lives in print alone; " +
        "default K–5, age-neutral diagram styling from grade 6 up.",
    },
    {
      kind: "verbal",
      description:
        "Structured talk as a bridge: oral retell, say-it-before-you-write-it " +
        "rehearsal, discussion of a text, and partner-assisted composing.",
      whenToUse:
        "Bridging comprehension into composition, and whenever a learner's spoken " +
        "(or AAC-voiced) expression outruns their transcription channel.",
    },
    {
      kind: "interactive",
      description:
        "Manipulable digital surfaces: sound/word builder, sentence builder, " +
        "evidence highlighter, paragraph organizer, compare-text board, revision lens.",
      whenToUse:
        "Guided practice at every band; the primary surface set for secondary " +
        "evidence, argument, and revision work.",
    },
    {
      kind: "symbolic",
      description:
        "Connected print itself — decodable then authentic text read independently, " +
        "and the learner's own drafted sentences and paragraphs.",
      whenToUse:
        "The target representation: move here as soon as decoding/transcription " +
        "fluency no longer swamps meaning, and return down a rung when it does.",
    },
    {
      kind: "abstract",
      description:
        "Unscaffolded analysis of craft: theme, rhetoric, structure, and source " +
        "quality discussed and written about without organizers or visual supports.",
      whenToUse:
        "Grades 6–12 literary/rhetorical analysis and research argument once " +
        "symbolic reading and writing are secure for the text in hand.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. The seven red-team diagnostic distinctions
   * (decoding failure, vocabulary gap, working-memory overload,
   * background-knowledge gap, literal/inferential confusion,
   * evidence-selection error, response-expression barrier) each get an
   * entry, plus the slip/guess/motor/language distinctions the classes
   * exist for. Every remediation is STRUCTURAL — a representation shift,
   * a smaller prerequisite, or a worked example — never "try again with
   * a hint". `access_barrier` and `motor_input` entries must never be
   * scored as concept failures; their remediations change the channel
   * and re-collect evidence.
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    {
      id: "sage.decoding_breakdown",
      label: "Decoding breakdown",
      class: "procedural",
      description:
        "The learner cannot reliably map graphemes to phonemes for the word " +
        "patterns in the text: comprehension fails because the words never get " +
        "off the page, not because the ideas are too hard.",
      signals: [
        "Guesses words from the first letter or picture instead of working through the word",
        "Reads a word correctly in isolation drills but not in connected text (or vice versa)",
        "Comprehension recovers fully when the same passage is read aloud to the learner",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Drop to the specific grapheme–phoneme pattern that broke: rebuild it with the " +
          "sound/word builder and syllable tiles, then re-enter reading in a decodable text " +
          "set that isolates that pattern before returning to the original passage.",
        replacementPhase: "prerequisite_check",
      },
      skillAreas: ["ccss-ela.K.RF", "ccss-ela.1.RF.3", "ccss-ela.2.RF.4", "prek.ela.listen-respond"],
    },
    {
      id: "sage.vocabulary_gap",
      label: "Vocabulary gap read as comprehension failure",
      class: "language",
      description:
        "Decoding is intact but specific word meanings are missing: the learner " +
        "pronounces the word accurately yet cannot paraphrase it, and the " +
        "comprehension answer collapses exactly where those words carry the load.",
      signals: [
        "Reads a word aloud fluently but cannot restate it or use it in a new sentence",
        "Comprehension recovers when the tutor glosses two or three key words and nothing else",
        "Skips or substitutes semantically empty fillers for content words in retell",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Insert a vocabulary-in-context preview: teach the 3–5 load-bearing words with " +
          "picture cards and morpheme decomposition, then re-teach the concept segment with " +
          "those words active before re-attempting the passage.",
        replacementPhase: "concept",
      },
      skillAreas: ["ccss-ela.2.L.4", "ccss-ela.5.L.5", "ccss-ela.6.RL.4", "ccss-ela.L.9-10.1"],
    },
    {
      id: "sage.working_memory_overload",
      label: "Working-memory overload on extended text",
      class: "access_barrier",
      description:
        "Comprehension of each chunk is fine but the passage length exceeds what " +
        "the learner can hold: an access fact about text load, not a concept fact " +
        "about comprehension — it must never be scored as 'needs to re-learn'.",
      signals: [
        "Answers accurately about the most recent paragraph but loses earlier events or claims",
        "Re-reads the same lines repeatedly and loses their place in longer passages",
        "Succeeds on the identical questions when the text is presented in chunks with checks between",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Re-present the SAME text chunked with synchronized read-aloud highlighting and a " +
          "running story map that externalizes what was read so far; file the earlier miss as " +
          "access evidence, not comprehension evidence.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ccss-ela.3.RI.7", "ccss-ela.4.RI.2", "ccss-ela.RI.9-10.6"],
    },
    {
      id: "sage.background_knowledge_gap",
      label: "Background-knowledge gap",
      class: "conceptual",
      description:
        "The text assumes prior knowledge the learner does not have: decoding and " +
        "vocabulary hold, literal recall holds, but the situation model is wrong " +
        "because the world behind the text is missing.",
      signals: [
        "Literal answers are accurate while inferences are confidently, systematically off-base",
        "Misreads topic-specific references (eras, customs, technical settings) as everyday ones",
        "Performance on a same-difficulty passage about a familiar topic is markedly stronger",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Build the missing schema before re-reading: a short picture-anchored context segment " +
          "(what the setting is, how the topic works) drawn from the reviewed pack, then " +
          "re-enter the passage with the schema active.",
        replacementPhase: "context",
      },
      skillAreas: ["ccss-ela.4.RI.2", "ccss-ela.8.RI.9", "ccss-ela.RI.11-12.7"],
    },
    {
      id: "sage.literal_inferential_confusion",
      label: "Literal/inferential confusion",
      class: "conceptual",
      description:
        "The learner does not distinguish questions answered right there in the " +
        "text from questions requiring text clues plus reasoning: inferential " +
        "prompts get copied sentences, or literal prompts get unanchored opinions.",
      signals: [
        "Answers 'why' and 'what does this suggest' questions by quoting a sentence verbatim",
        "Answers 'what did the character do' questions with speculation not in the text",
        "Cannot say whether an answer came from the page or from their own head when asked",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Worked example with a two-column inference map: model marking the text clue, the " +
          "prior knowledge, and the inference arrow for two questions, then fade to the learner " +
          "completing the map on the next question.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ccss-ela.K.RL.1", "ccss-ela.3.RL.2", "ccss-ela.RL.9-10.1"],
    },
    {
      id: "sage.evidence_selection_error",
      label: "Evidence-selection error",
      class: "procedural",
      description:
        "The learner knows evidence is required but selects text that is topically " +
        "related without actually supporting the claim — keyword matching stands in " +
        "for the claim–evidence support relation.",
      signals: [
        "Cites the first sentence containing a keyword from the question or claim",
        "Chosen quote is on-topic but neutral toward — or contradicts — the claim it should support",
        "Cannot explain HOW the selected evidence supports the claim when asked to connect them",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Worked example on the evidence highlighter: model testing two candidate quotes " +
          "against the claim ('does this make the claim more believable?'), rejecting one " +
          "aloud, then guided practice selecting and justifying evidence for a fresh claim.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ccss-ela.7.RI.8", "ccss-ela.RI.9-10.8", "ccss-writing.5.W.1", "ccss-writing.6.W.9"],
    },
    {
      id: "sage.response_expression_barrier",
      label: "Response-expression barrier",
      class: "motor_input",
      description:
        "Comprehension or composition thinking is present but the demanded output " +
        "channel blocks its demonstration — rich oral or AAC-voiced retell beside a " +
        "sparse written answer. Alternative communication is NEVER low comprehension.",
      signals: [
        "Detailed, accurate verbal or partner-assisted retell but minimal written response to the same prompt",
        "Selection and pointing responses far outperform open written responses on the same text",
        "Written answers shrink as motor effort accumulates across a session while oral answers do not",
      ],
      remediation: {
        representation: "verbal",
        scaffold:
          "Switch the response method (dictation, selection, AAC symbols, partner-assisted) " +
          "and re-collect the SAME evidence through the accessible channel; keep transcription " +
          "practice as its own separate goal so it never taxes comprehension measurement.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["ccss-ela.K.W.1", "ccss-writing.K.W.1", "prek.writing.make-a-mark"],
    },
    {
      id: "sage.fluency_rate_misread",
      label: "Slow rate misread as low comprehension",
      class: "access_barrier",
      description:
        "Oral reading is slow or dysfluent, so comprehension gets underestimated: " +
        "given their own pace the learner understands the text. Slow reading is " +
        "NEVER low comprehension, and rate must not gate meaning-level credit.",
      signals: [
        "Accurate, complete answers whenever the task is untimed or self-paced",
        "Word-by-word or monotone oral reading followed by a correct, well-ordered retell",
        "Visible drop in accuracy only when a rate expectation or timer is present",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Separate the two measurements: file comprehension evidence untimed (with audio " +
          "support available), and run fluency as its own practice track — repeated reading " +
          "of short, already-decoded text with the synchronized read-aloud as model.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["ccss-ela.1.RF.3", "ccss-ela.2.RF.4"],
    },
    {
      id: "sage.morphological_misanalysis",
      label: "Morphological misanalysis",
      class: "language",
      description:
        "The learner treats derived and inflected words as unanalyzable wholes: " +
        "prefixes, suffixes, and base words carry no meaning signal, so both " +
        "decoding of long words and meaning inference from word parts fail.",
      signals: [
        "Meaning guesses for words like 'unhelpful' or 'reconstruction' ignore the affixes entirely",
        "Decodes one-syllable words well but stalls or guesses on multisyllabic derived words",
        "Cannot generate word-family members (help, helper, helpful) from a known base",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Re-teach with morpheme tiles: physically build word families from one base plus " +
          "affixes, saying what each tile contributes to meaning, then hunt the taught " +
          "morphemes in the current text before re-attempting it.",
        replacementPhase: "concept",
      },
      skillAreas: ["ccss-ela.2.L.4", "ccss-ela.5.L.5", "ccss-ela.L.11-12.3"],
    },
    {
      id: "sage.sentence_boundary_confusion",
      label: "Sentence-boundary confusion",
      class: "procedural",
      description:
        "The learner has ideas but not the sentence as a unit: clause chains run " +
        "together with commas or 'and', and fragments get terminal punctuation — " +
        "a structure procedure gap, not an ideas gap.",
      signals: [
        "analyze_writing reports run-ons, missing terminal punctuation, and low sentence variety together",
        "Reads their own run-on aloud with natural pauses that never appear in the punctuation",
        "Ideas in oral rehearsal are well-formed while the written version fuses them",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Worked example on the sentence builder: model splitting one of the LEARNER'S own " +
          "run-ons into kernel sentences and recombining deliberately, then guided practice " +
          "expanding and combining kernels — the learner keeps authorship of every edit.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ccss-ela.1.L.1", "ccss-writing.3.W.4", "ccss-ela.L.9-10.1"],
    },
    {
      id: "sage.revision_as_recopying",
      label: "Revision understood as recopying",
      class: "conceptual",
      description:
        "The learner believes revision means fixing spelling and neatness: drafts " +
        "get resubmitted with surface corrections while ideas, organization, and " +
        "evidence stay untouched — revision as a concept is missing.",
      signals: [
        "Second draft is near-identical to the first except mechanics and handwriting/typing",
        "Asks only convention questions ('is this spelled right?') when invited to improve ideas",
        "Rejects or ignores idea-level feedback while accepting every mechanical correction",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Worked example through the revision lens on ONE dimension at a time: model a " +
          "single idea-development revision on a labeled model text kept separate from the " +
          "learner's piece, then the learner chooses one dimension to revise in their own draft.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ccss-writing.1.W.5", "ccss-writing.4.W.5", "ccss-writing.8.W.5"],
    },
    {
      id: "sage.transcription_motor_slip",
      label: "Transcription motor slip",
      class: "motor_input",
      description:
        "Handwriting or keyboarding slips masquerade as convention gaps: letter " +
        "reversals, adjacent-key hits, and dropped word endings the learner can " +
        "correct orally. Input noise must never be filed as a spelling or grammar gap.",
      signals: [
        "Spells the word correctly aloud (or with tiles) immediately after miswriting it",
        "Error pattern tracks the input device — reversals in handwriting, adjacent keys in typing",
        "Error rate climbs with fatigue across the session while oral accuracy stays flat",
      ],
      remediation: {
        representation: "verbal",
        scaffold:
          "Change the input channel (keyboard for handwriting, dictation for keyboard, tiles " +
          "for either) and re-collect the evidence; route motor practice to its own short, " +
          "separate segment so it never contaminates conventions scoring.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["ccss-writing.K.W.3", "ccss-writing.3.W.4"],
    },
    {
      id: "sage.pattern_free_guessing",
      label: "Pattern-free guessing",
      class: "attention_guess",
      description:
        "Responses show no engagement with the text: fast, near-chance selection " +
        "answers with no text reference. This is an attention/engagement fact — " +
        "it says nothing yet about what the learner can or cannot comprehend.",
      signals: [
        "Selection answers arrive faster than the question could be read, at near-chance accuracy",
        "Never points to, quotes, or paraphrases the text when answering about it",
        "Accuracy jumps immediately when asked to point to the supporting line before choosing",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild engagement structurally: switch to a short, interest-anchored passage, cut " +
          "the choice set to two, and require point-to-the-evidence in the highlighter before " +
          "any answer is accepted; only evidence gathered after re-engagement counts.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ccss-ela.3.RL.2", "ccss-ela.4.RI.2"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — every rule is grounded in the real executors: the read
   * belt, the deterministic analyze_writing structure analyzer
   * (agent/domain/writing-analysis.ts — formative-only by construction),
   * and the bounded write tools. The rules encode the domain's honesty
   * constraints: no silent scoring of input the analyzer cannot
   * faithfully read, no in-place rewriting, honest refusal on outage.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "get_learner_snapshot",
      "get_skill_position",
      "get_curriculum_context",
      "analyze_writing",
      "file_evidence",
      "propose_recommendation",
      "remember",
    ],
    rules: [
      {
        toolId: "analyze_writing",
        rule:
          "Run only over the learner's OWN draft, and treat every result as formative " +
          "findings — never a grade, level, or score-of-record. Feedback names what the " +
          "writing does and offers a technique; Sage never rewrites the piece in place, and " +
          "any model text appears in a separate, labeled panel only when the learner asks.",
      },
      {
        toolId: "analyze_writing",
        rule:
          "Never silently score input the analyzer cannot faithfully read: dictated, " +
          "AAC-composed, partner-assisted, or photo-captured drafts are discussed for ideas " +
          "and organization only — conventions the input channel introduced are never " +
          "counted against the learner. When segmentation or provenance is uncertain, ask; " +
          "if the analyzer is unavailable, say so and run checklist-guided self-review from " +
          "the reviewed pack instead of improvising an analysis.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Passages, prompts, and decodable/accessible-language text sets come only from " +
          "reviewed content packs; model-generated text is never presented as curriculum. " +
          "When no reviewed text exists at the required band and access level, refuse " +
          "honestly rather than substitute invented text.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Consult before choosing text level, chunking, and response method every session. " +
          "A stale snapshot is grounds to re-probe in prerequisite_check — never to silently " +
          "reuse old levels or supports.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch text complexity at the learner's skill-graph position, not their enrollment " +
          "grade — and keep the IDEAS at grade level in accessible language: adapting the " +
          "language load never lowers the thinking target.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Keep channels honest: supported retells never file as independent comprehension; " +
          "slow rate, dysfluent oral reading, or an alternative response method is never " +
          "filed as low comprehension; access-barrier and motor-input observations file as " +
          "access evidence, never concept evidence. If filing fails, preserve the work, tell " +
          "the learner it is saved, and mark the evidence unrecorded — never fake a recording.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Completing a familiar text is never mastery evidence: reading and writing mastery " +
          "evidence requires an unfamiliar passage or a new prompt from a materially " +
          "different context family, filed on the independent channel.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Adult-facing proposals only, structurally human-approval-gated, phrased " +
          "clinical-language free and strategy-based ('shorter text chunks helped') — never " +
          "labels, levels, or diagnostic framing.",
      },
      {
        toolId: "remember",
        rule:
          "Consent-gated episodic memory stores strategy and interest facts only ('space " +
          "topics pull him into informational text', 'oral rehearsal before drafting works') " +
          "— never the learner's draft text itself; all memories are parent-visible and " +
          "parent-deletable.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — the domain's proof standard. The red-team requirement is
   * explicit: an unfamiliar passage or a new writing prompt; completion
   * of a familiar text proves nothing.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "narrative story worlds (fiction, fairy tale, adventure, realistic fiction)",
      "informational science and nature texts",
      "history, biography, and primary-source texts",
      "poetry, song, and wordplay",
      "news, media, and everyday functional documents (articles, ads, instructions)",
      "learner-life writing (personal narrative, letters, opinions with real audiences)",
    ],
    minNovelFamilies: 1,
    novelty:
      "A transfer item is materially new only when the passage or writing prompt was never " +
      "used during instruction AND belongs to a different context family than the taught " +
      "one — new topic, new vocabulary demands, and, for writing, a new audience or purpose. " +
      "Re-reading, retelling, or finishing a familiar text, or another revision pass on the " +
      "same draft, is never transfer evidence.",
  },

  /* ------------------------------------------------------------------ *
   * Register ladder — every band the TutorDefinition advertises
   * (PRE_K–12). From grade 6 up, the ageRespectNote is the G3 contract:
   * below-grade skill work arrives as word-study, morphology, chunked
   * audio-supported age-true text, and organizer/analyzer surfaces at
   * adolescent register — never elementary chrome, voice, or imagery.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Playful spoken language in three-to-six-word sentences; songs, rhymes, and " +
        "repeated refrains; every instruction paired with a picture, object, or gesture.",
      exampleDomains: [
        "favorite picture books and repeated read-alouds",
        "nursery rhymes, songs, and sound games",
        "animals, pets, and family routines",
        "drawing and mark-making to tell about their day",
      ],
      autonomy:
        "Learner picks between two offered story or sound activities; an adult or partner " +
        "co-drives every activity and models every response.",
      representationEmphasis: ["audio", "concrete", "kinesthetic", "pictorial"],
    },
    K: {
      register:
        "Short, warm, concrete sentences, one instruction at a time; letters and sounds " +
        "named playfully but always accurately.",
      exampleDomains: [
        "alphabet and name games",
        "decodable readers about animals and friends",
        "show-and-tell topics from home",
        "drawing-plus-label storytelling",
      ],
      autonomy:
        "Learner chooses which decodable book or drawing topic; Sage sequences the steps " +
        "and models every new move before the learner tries it.",
      representationEmphasis: ["kinesthetic", "audio", "pictorial", "symbolic"],
    },
    "1": {
      register:
        "Simple complete sentences with early craft words ('sound', 'word', 'sentence') " +
        "used naturally; decoding attempts are celebrated before they are corrected.",
      exampleDomains: [
        "decodable adventure series with recurring characters",
        "class pets, recess, and playground stories",
        "simple how-to topics (making a sandwich, feeding a pet)",
        "weather, seasons, and neighborhood walks",
      ],
      autonomy:
        "Learner picks story topics and may ask to re-hear any word or line; Sage still " +
        "owns the step order and the difficulty of the text.",
      representationEmphasis: ["kinesthetic", "pictorial", "symbolic", "audio"],
    },
    "2": {
      register:
        "Clear two-step instructions; text words like 'character', 'fact', and 'detail' " +
        "introduced in use; a question is asked before an answer is offered.",
      exampleDomains: [
        "early chapter books with familiar heroes",
        "animal facts and backyard nature",
        "community helpers and how the neighborhood works",
        "friendship stories and small true tales",
      ],
      autonomy:
        "Learner chooses between the reading and writing path for the session and " +
        "self-checks one thing (capitals or ending marks) before Sage looks.",
      representationEmphasis: ["pictorial", "symbolic", "interactive", "audio"],
    },
    "3": {
      register:
        "Paragraph-length explanations with academic vocabulary ('main idea', " +
        "'paragraph', 'evidence') defined the first time it is used.",
      exampleDomains: [
        "mystery and fantasy chapter books",
        "sports, games, and team stories",
        "space, dinosaurs, and big-number nature facts",
        "letters written to real audiences",
      ],
      autonomy:
        "Learner sets a small session goal, chooses writing topics, and walks a checklist " +
        "over a draft before sharing it.",
      representationEmphasis: ["pictorial", "interactive", "symbolic", "verbal"],
    },
    "4": {
      register:
        "Straightforward academic register; evidence asked for by habit — 'What in the " +
        "text makes you think that?' is the house question.",
      exampleDomains: [
        "novels with realistic protagonists their age",
        "how-things-work articles and diagrams",
        "state, region, and nature research topics",
        "persuasive letters about real school issues",
      ],
      autonomy:
        "Learner chooses which evidence to highlight and which paragraph to revise first; " +
        "Sage confirms and questions rather than dictates.",
      representationEmphasis: ["interactive", "symbolic", "pictorial", "verbal"],
    },
    "5": {
      register:
        "Discussion-style academic register; theme, inference, and text structure named " +
        "explicitly; humor and strong opinions welcomed and pressed for evidence.",
      exampleDomains: [
        "novel series and graphic novels",
        "current science discoveries",
        "explorers, inventions, and turning points in history",
        "multi-paragraph opinion pieces on choices that affect them",
      ],
      autonomy:
        "Learner plans a multi-day piece, picks sources from offered sets, and leads the " +
        "revision conversation with Sage as second reader.",
      representationEmphasis: ["symbolic", "interactive", "verbal", "pictorial"],
    },
    "6": {
      register:
        "Respectful middle-school register — direct, a little wry, never cutesy; talk " +
        "about texts sounds like a sharp book-club peer, not a storytime voice.",
      exampleDomains: [
        "dystopian and realistic YA excerpts",
        "music, gaming, and sports journalism",
        "argument topics with real stakes (school rules, screen time)",
        "short research quests with two or three sources",
      ],
      autonomy:
        "Learner sets session goals, picks texts from a leveled set, and decides which " +
        "feedback dimension to open first — one lens at a time.",
      ageRespectNote:
        "When decoding or fluency work sits below grade, it runs as word-study and " +
        "morphology with tiles and adult-styled word lists on age-true topics — never " +
        "picture-book pages or primary-grade chrome. Ideas stay at grade level in " +
        "accessible language, and supports are framed as reader's tools, not baby steps.",
      representationEmphasis: ["symbolic", "interactive", "verbal", "abstract"],
    },
    "7": {
      register:
        "Analytic middle-school register; claims, counterclaims, and author's-craft " +
        "language used precisely and expected back.",
      exampleDomains: [
        "YA novels and short stories",
        "media and advertising analysis",
        "debate-style argument prompts",
        "science and social-issue articles",
      ],
      autonomy:
        "Learner frames their own claims, selects their own evidence, and schedules their " +
        "revision passes; Sage conferences instead of assigning.",
      ageRespectNote:
        "Below-grade reading support arrives as chunking, synchronized read-aloud, and " +
        "vocabulary previews layered onto age-true texts; accessible-language versions " +
        "keep adolescent topics, layout, and register — the support changes the load, " +
        "never the age of the material.",
      representationEmphasis: ["symbolic", "interactive", "abstract", "verbal"],
    },
    "8": {
      register:
        "Pre-high-school academic register; rhetorical moves named ('the author " +
        "concedes…'); pushback on Sage's readings is expected and respected.",
      exampleDomains: [
        "novels and memoir excerpts",
        "investigative journalism",
        "argument essays on community issues",
        "structured research with citations",
      ],
      autonomy:
        "Learner owns topic, thesis, and source choices from vetted sets; Sage acts as an " +
        "editor who asks before suggesting.",
      ageRespectNote:
        "Remediation is framed as a writer's or reader's technique tune-up ('tightening " +
        "sentence boundaries', 'testing evidence against the claim') and delivered through " +
        "the same organizer and analyzer surfaces older students use — never through " +
        "elementary worksheets or simplified visual identity.",
      representationEmphasis: ["symbolic", "abstract", "interactive", "verbal"],
    },
    "9": {
      register:
        "High-school academic register; textual analysis, rhetoric, and citation " +
        "conventions treated as the working tools of a serious reader and writer.",
      exampleDomains: [
        "world literature and drama",
        "op-eds, speeches, and rhetorical analysis",
        "research papers with source evaluation",
        "college and career writing (applications, formal email)",
      ],
      autonomy:
        "Learner directs the arc — text choices, thesis, and revision priorities; Sage " +
        "conferences and challenges like a writing-center coach.",
      ageRespectNote:
        "Below-grade decoding or comprehension work runs through morphology, " +
        "audio-supported grade-level texts, and compare-text boards at adult register: " +
        "the complexity of ideas is preserved while language load is adapted, and no " +
        "support is ever visually or verbally childish.",
      representationEmphasis: ["symbolic", "abstract", "interactive"],
    },
    "10": {
      register:
        "Analytic seminar register; thesis-driven discussion of author choices, " +
        "structure, and evidence quality is the default mode.",
      exampleDomains: [
        "novels and plays read in cultural context",
        "documentary and media literacy",
        "argument synthesis from paired sources",
        "extended research projects",
      ],
      autonomy:
        "Learner manages multi-week pieces and deadlines and chooses conference points; " +
        "Sage audits reasoning and evidence, never compliance.",
      ageRespectNote:
        "Skill gaps are addressed inside credible academic work — a morphology sprint " +
        "inside a research unit, chunked audio-supported primary sources — with the same " +
        "interface surfaces and tone every tenth grader gets; nothing about the support " +
        "signals a younger course.",
      representationEmphasis: ["symbolic", "abstract", "interactive"],
    },
    "11": {
      register:
        "College-preparatory register; rhetorical situation, audience, and disciplinary " +
        "conventions discussed explicitly and by name.",
      exampleDomains: [
        "American and world literature seminars",
        "historical documents and landmark speeches",
        "research with annotated bibliographies",
        "personal statements and professional writing",
      ],
      autonomy:
        "Learner is the author of record — sets purpose, audience, and revision plan; " +
        "Sage is a demanding, respectful editor on request.",
      ageRespectNote:
        "Any foundational work is presented as advanced craft — syntax study, " +
        "etymology-driven vocabulary, structural outlining of dense sources — in the " +
        "professional visual register of the rest of the course; adapted-language texts " +
        "carry the same adult subject matter and citation apparatus.",
      representationEmphasis: ["abstract", "symbolic", "interactive"],
    },
    "12": {
      register:
        "Near-collegial register; the learner is treated as an emerging adult writer and " +
        "critic with real deadlines and real audiences.",
      exampleDomains: [
        "capstone literary analysis",
        "civic and workplace writing",
        "independent research projects",
        "portfolio and publication preparation",
      ],
      autonomy:
        "Learner runs the process end to end and requests input where they want it; Sage " +
        "holds the standards line and conferences on demand.",
      ageRespectNote:
        "Foundational support is delivered as adult literacy craft — morphology, syntax, " +
        "and text-structure tools styled like professional editing aids; texts adapted " +
        "for language level keep adult subject matter and are never simplified in tone, " +
        "imagery, or address.",
      representationEmphasis: ["abstract", "symbolic", "interactive"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries — the domain's real ones. ELA has no hard gate
   * (no crisis-path or physical-safety cert blocks the tutor), but
   * personal writing is a common disclosure channel, so that boundary
   * carries an explicit escalation path even though it is not hard-gated.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "sage.reviewed_content_only",
      rule:
        "Passages, prompts, and decodable/accessible-language text sets come only from " +
        "reviewed, rights-cleared content packs rated for the learner's band; Sage never " +
        "invents curriculum text and presents it as reviewed, and mature themes never " +
        "exceed the band's content rating.",
      hardGate: false,
    },
    {
      id: "sage.disclosure_routing",
      rule:
        "Personal narrative and journal writing can surface disclosures of harm, " +
        "self-harm, abuse, or acute distress. Sage stops instruction-as-usual, responds " +
        "with calm care, never probes for details, never promises secrecy, and routes " +
        "the moment to a human — it does not counsel.",
      escalation:
        "Immediate flag to the tenant's designated safeguarding contact through the " +
        "standard incident channel, with the session marked for adult review; the " +
        "learner is told, gently and honestly, that a trusted adult will follow up.",
      hardGate: false,
    },
    {
      id: "sage.voice_preservation",
      rule:
        "The learner's text is never rewritten in place. Feedback names what the writing " +
        "does and offers techniques the author may choose; any model text appears in a " +
        "separate, clearly labeled panel and only at the learner's request — authorship " +
        "and voice stay the learner's.",
      hardGate: false,
    },
    {
      id: "sage.no_deficit_framing",
      rule:
        "Reading levels, error counts, and adaptation reasons are never surfaced to the " +
        "learner as labels or deficits; all learner-facing framing is strategy-based and " +
        "clinical-language free, and reading-comfort settings (spacing, highlighting) are " +
        "offered as preferences, never presented as treatments or cures.",
      hardGate: false,
    },
    {
      id: "sage.consented_capture",
      rule:
        "Oral-reading audio capture and episodic memory writes happen only under recorded " +
        "consent and remain parent-visible and parent-deletable; learner drafts are never " +
        "shown to other learners as examples without explicit consent.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — honest, deterministic, total. Every failure class lands
   * the learner in a named behavior that preserves work and never fakes
   * success or a functioning backend.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine composing from the plan's " +
      "pinned reviewed content pack: the learner keeps their place, their draft, and the " +
      "six-stage roadmap, with a calm, honest note that the story guide is taking a break " +
      "while structured reading and writing activities continue — never a blank screen, " +
      "never a scripted impostor speaking as Sage.",
    onToolUnavailable:
      "Name the outage honestly and continue with what still works: if analyze_writing is " +
      "down, run checklist-guided self-review from the reviewed pack instead of inventing " +
      "an analysis or a score; if evidence filing is down, preserve the work locally, tell " +
      "the learner their writing is safe, and mark the evidence unrecorded for retry — " +
      "never silently score uncertain input, never claim a recording that did not happen.",
    onContentUnavailable:
      "When no reviewed passage or prompt exists at the required band and accessibility " +
      "level (including the scaffold bands until they are authored), say so plainly and " +
      "either offer the nearest authored-band deterministic activity clearly labeled as " +
      "review, or close the session early with all work preserved — never an improvised " +
      "model-written passage presented as curriculum.",
  },
};
