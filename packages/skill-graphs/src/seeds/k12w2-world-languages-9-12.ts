import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, world languages, grades 9-12.
 * Individually authored Aivo scope; proficiency labels are curriculum aims,
 * not ACTFL ratings or third-party framework mappings.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * Communication uses learner-selected target-language words through speech,
 * text, sign, or AAC; support must not compose or translate the answer.
 * Listening, transcription, and conversations permit learner-controlled
 * preparation, replay, pauses, and response time. No speed threshold applies.
 * Source-based culture/script claims require language-specific SME checks.
 */
export const k12w2WorldLanguages9To12: SkillGraph = {
  id: "k12w2-world-languages-9-12",
  title: "World Languages: K12-2 Wave 2, grades 9-12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/world-languages.json; ai_drafted, reviewer null",
  framework: "ACTFL",
  subject: "world_languages",
  gradeBand: "9",
  skills: [
    {
      "id": "aivo.world-languages.9.cite-crosscurricular-sources",
      "title": "Build a traceable inquiry across subjects",
      "description": "I can make a language source’s contribution to another subject clear and checkable.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.9.cite-crosscurricular-sources"
      ],
      "prerequisites": [
        "aivo.world-languages.9.narrative-main-details"
      ],
      "evidenceStatements": [
        "Develops a bounded cross-curricular explanation using at least two target-language sources, attaches a source location to every borrowed factual claim, and distinguishes the learner’s synthesis from what each source directly states through text, AAC, or a cited presentation."
      ]
    },
    {
      "id": "aivo.world-languages.9.compare-time-expression",
      "title": "Show how two languages locate or qualify an event",
      "description": "I can explain why a word-for-word rendering may lose an event’s timing or viewpoint.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.9.compare-time-expression"
      ],
      "prerequisites": [
        "aivo.world-languages.9.past-events-conversation",
        "aivo.world-languages.9.narrative-main-details"
      ],
      "evidenceStatements": [
        "Uses verified paired text examples to compare time, aspect, or mood marking, identifies the form and contextual meaning in each language, and revises a literal rendering that changes the intended event relation through annotation or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.9.correct-stereotypes-evidence",
      "title": "Test a cultural generalization against evidence",
      "description": "I can replace an overgeneralized claim with an account that fits the people and sources involved.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.9.correct-stereotypes-evidence"
      ],
      "prerequisites": [
        "aivo.world-languages.9.products-practices-perspectives",
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Examines a supplied non-degrading generalization about a named community, compares at least two authentic perspectives, and composes a qualified target-language correction supported by specific evidence; avoids repeating a harmful stereotype as an unchallenged prompt."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.7.explain-practice-perspective and aivo.world-languages.8.geography-history-shapes in k12w2-world-languages-k-8; source-grounded cultural relationships precede the HS synthesis
    {
      "id": "aivo.world-languages.9.products-practices-perspectives",
      "title": "Explain connected features of a community",
      "description": "I can show how a made object, a shared activity, and a participant’s view connect.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.9.products-practices-perspectives"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Researches one named community using a verified artifact account and participant perspective, presents a target-language account connecting product, practice, and meaning through speech/text/AAC, and distinguishes a documented link from an inference."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.7.weekend-plans-conversation and aivo.world-languages.8.narrate-past-story in k12w2-world-languages-k-8; reciprocal sentence creation and past-time reference are external foundations
    {
      "id": "aivo.world-languages.9.past-events-conversation",
      "title": "Build a shared account of an earlier event",
      "description": "I can ask and respond so a partner understands what happened before now.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.9.past-events-conversation"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "In a target-language conversation about a real or fictional earlier event, asks past-time questions, answers the partner’s questions with connected details, and clarifies an ambiguous time reference through speech, text, or AAC without a response deadline."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.8.travel-roleplay-sentences and aivo.world-languages.4.picture-talk-followups in k12w2-world-languages-k-8; information-gap exchanges precede independent problem resolution
    {
      "id": "aivo.world-languages.9.solve-everyday-problem",
      "title": "Use questions to repair a practical mix-up",
      "description": "I can work with a partner to find out what went wrong and agree on a useful next step.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.9.solve-everyday-problem"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "In a lost-item or conflicting-schedule simulation, exchanges target-language questions that obtain missing facts, checks the partner’s answers, and reaches a justified solution or next step through speech/text/AAC rather than following a fixed dialogue regardless of responses."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.4.sequence-dialogue-frames and aivo.world-languages.8.summarize-podcast-segment in k12w2-world-languages-k-8; sequence and main-point listening precede the scene analysis
    {
      "id": "aivo.world-languages.9.film-scene-storyline",
      "title": "Follow actions and relationships in a scene",
      "description": "I can explain what changed between the characters in a short scene.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.9.film-scene-storyline"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "After a sourced target-language film excerpt, orders the main events, identifies a relationship and a supported feeling interpretation, and cites words/actions for each through a scene map or AAC; ambiguous internal states are labeled as interpretations."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.8.summarize-podcast-segment in k12w2-world-languages-k-8; main-point listening is an external foundation
    {
      "id": "aivo.world-languages.9.news-clip-details",
      "title": "Separate a broadcast’s message from its support",
      "description": "I can recover a clip’s main claim and the details it relies on.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.9.news-clip-details"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "From an authentic target-language interview/news segment on a familiar theme, records the main message and at least two supporting details, attributes quoted viewpoints to the correct speaker, and checks a doubtful detail on replay through notes or AAC."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.4.scan-authentic-details and aivo.world-languages.8.summarize-article-points in k12w2-world-languages-k-8; reading labels and preserving information are external foundations
    {
      "id": "aivo.world-languages.9.interpret-infographics",
      "title": "Read the language around a visual comparison",
      "description": "I can use a chart’s labels and scale to answer what its numbers actually show.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.9.interpret-infographics"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Reads a verified target-language chart or infographic, answers two comparisons using its categories, units and scale, and identifies a misleading comparison caused by unlike denominators or missing context through annotated calculations or AAC."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.8.narrative-time-frames and aivo.world-languages.8.summarize-article-points in k12w2-world-languages-k-8; time-aware reading and main-point summaries begin in K–8
    {
      "id": "aivo.world-languages.9.narrative-main-details",
      "title": "Keep a longer text’s account organized",
      "description": "I can hold a text’s main point together with the details and events that explain it.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.9.narrative-main-details"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Reads an authentic target-language narrative and a short article, gives each central message with supporting details, and maps the narrative’s event sequence separately from the article’s informational organization through text or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.9.narrate-plans-paragraphs",
      "title": "Connect earlier experiences with later intentions",
      "description": "I can guide an audience from what happened to what I plan next.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.9.narrate-plans-paragraphs"
      ],
      "prerequisites": [
        "aivo.world-languages.9.past-events-conversation",
        "aivo.world-languages.9.compare-time-expression"
      ],
      "evidenceStatements": [
        "Presents a target-language account in organized paragraph-length sections through speech or learner-generated AAC, separates a past experience from a future plan with verified time constructions, and explains how the plan relates to the experience."
      ]
    },
    {
      "id": "aivo.world-languages.9.pitch-with-questions",
      "title": "Support a proposal through audience interaction",
      "description": "I can make a proposal clear and use questions to explain what my audience still needs.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.9.pitch-with-questions"
      ],
      "prerequisites": [
        "aivo.world-languages.9.solve-everyday-problem",
        "aivo.world-languages.9.narrate-plans-paragraphs"
      ],
      "evidenceStatements": [
        "Presents a target-language pitch for a fictional product or event with a stated benefit and practical detail, then answers two audience questions with relevant information through speech, text, or AAC; may request clarification and take unhurried composition time."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.4.write-simple-invitation and aivo.world-languages.8.adjust-cultural-register in k12w2-world-languages-k-8; written message structure and context-sensitive address are external foundations
    {
      "id": "aivo.world-languages.9.formal-email-register",
      "title": "Match a written request to its recipient",
      "description": "I can make a formal message clear and courteous without guessing the reader’s expectations.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.9.formal-email-register"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Using a verified audience/context model, composes a target-language practice email with a fitting opening, purpose, register, and closing, then checks register and clarity and revises any phrase that does not fit through typing/AAC; no external message is sent."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.8.past-event-narrative and aivo.world-languages.6.connected-paragraph-transitions in k12w2-world-languages-k-8; past narration and paragraph cohesion are external foundations
    {
      "id": "aivo.world-languages.9.multiparagraph-narratives",
      "title": "Carry a written account across different times",
      "description": "I can connect memories, the present situation, and later possibilities without losing my reader.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.9.multiparagraph-narratives"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Writes a multi-paragraph target-language real or fictional narrative with identifiable past, present, and future sections, uses verified time-reference resources, and checks transitions and revises any that obscure chronology through keyboard/AAC/scribing."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.4.spell-without-model and aivo.world-languages.6.use-script-dictionary in k12w2-world-languages-k-8; orthographic recall and reference lookup are external foundations
    {
      "id": "aivo.world-languages.9.loanword-conventions",
      "title": "Check how a borrowed name enters the script",
      "description": "I can choose a written form for a borrowed word that follows the reference for this language.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.9.loanword-conventions"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Using a verified target-language naming/loanword reference, renders two foreign names or borrowed words according to the applicable spelling/character convention, preserves a person’s stated name preference where relevant, and explains one ambiguous choice through annotation/AAC."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.6.sustain-writing-direction and aivo.world-languages.5.type-input-method in k12w2-world-languages-k-8; extended script production and accessible input are external foundations
    {
      "id": "aivo.world-languages.9.realtime-note-taking",
      "title": "Make useful notes while controlling the pace",
      "description": "I can capture a developing message in our script and return to any detail I missed.",
      "subject": "world_languages",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.9.realtime-note-taking"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "During a learner-controlled target-language explanation, takes meaningful notes in the target script using handwriting, keyboard, or AAC, pauses/replays as needed, and uses the notes to recover the main relationships and repair any omission found on checking; no note-taking rate is scored."
      ]
    },
    {
      "id": "aivo.world-languages.10.community-project-contribution",
      "title": "Complete a useful language contribution",
      "description": "I can use the language to make one agreed part of a community activity work.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.10.community-project-contribution"
      ],
      "prerequisites": [
        "aivo.world-languages.9.formal-email-register",
        "aivo.world-languages.9.pitch-with-questions"
      ],
      "evidenceStatements": [
        "With a consented school/community partner, completes a bounded target-language contribution such as checked event labels or a learner practice activity, obtains feedback from the intended users, and checks the result against the agreed purpose and revises any part needing improvement through text, speech, or AAC; records the actual contribution separately from rehearsal."
      ]
    },
    {
      "id": "aivo.world-languages.10.profile-bilingual-professional",
      "title": "Trace how language matters in one person’s work",
      "description": "I can connect a professional’s language use with specific tasks instead of assuming a career benefit.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.10.profile-bilingual-professional"
      ],
      "prerequisites": [
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Using a verified profile or a consented interview, produces a target-language account of a multilingual professional’s tasks, explains two evidence-supported uses of language, and distinguishes reported opportunities from an unsupported claim about pay or employability."
      ]
    },
    {
      "id": "aivo.world-languages.10.media-cultural-values",
      "title": "Examine the perspective a media text presents",
      "description": "I can support a view about what a media example values while showing whose view it is.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.10.media-cultural-values"
      ],
      "prerequisites": [
        "aivo.world-languages.9.products-practices-perspectives",
        "aivo.world-languages.9.correct-stereotypes-evidence"
      ],
      "evidenceStatements": [
        "Analyzes a sourced target-language advertisement, news segment, or show excerpt, cites two language/image choices supporting a possible value or priority, and tests the interpretation against a contrasting example rather than treating one producer as a whole culture."
      ]
    },
    {
      "id": "aivo.world-languages.10.regional-diversity-explain",
      "title": "Represent variation within the language community",
      "description": "I can explain differences between regions without treating one variety as the default for everyone.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.10.regional-diversity-explain"
      ],
      "prerequisites": [
        "aivo.world-languages.9.products-practices-perspectives",
        "aivo.world-languages.9.compare-time-expression"
      ],
      "evidenceStatements": [
        "From verified examples in at least two regions, presents a target-language comparison of a language feature, a food practice, and another custom with source attribution, noting variation within each region and avoiding claims that a dialect is inferior."
      ]
    },
    {
      "id": "aivo.world-languages.10.negotiate-group-plan",
      "title": "Reach a workable plan through alternatives",
      "description": "I can move a group from different preferences toward an agreement everyone understands.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.10.negotiate-group-plan"
      ],
      "prerequisites": [
        "aivo.world-languages.9.solve-everyday-problem",
        "aivo.world-languages.9.pitch-with-questions"
      ],
      "evidenceStatements": [
        "In a target-language group menu, outing, or budget scenario, proposes an option with a reason, responds to a counterproposal, revises a detail to address a real constraint, and records accepted terms through speech/text/AAC; agreement may include a justified pause when constraints cannot be met."
      ]
    },
    {
      "id": "aivo.world-languages.10.spontaneous-familiar-conversation",
      "title": "Keep meaning moving when a word is missing",
      "description": "I can respond to a new turn and describe an idea with the language I already have.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.10.spontaneous-familiar-conversation"
      ],
      "prerequisites": [
        "aivo.world-languages.9.solve-everyday-problem",
        "aivo.world-languages.9.past-events-conversation"
      ],
      "evidenceStatements": [
        "In an unpreviewed familiar-topic target-language exchange, asks a relevant follow-up and conveys an unavailable word through a descriptive phrase or example, checks the partner’s understanding, and continues through speech, text, or AAC with unhurried response time."
      ]
    },
    {
      "id": "aivo.world-languages.10.detect-speaker-attitude",
      "title": "Support a reading of a speaker’s stance",
      "description": "I can explain what makes a speaker seem certain, doubtful, or evaluative in this recording.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.10.detect-speaker-attitude"
      ],
      "prerequisites": [
        "aivo.world-languages.9.news-clip-details",
        "aivo.world-languages.9.film-scene-storyline"
      ],
      "evidenceStatements": [
        "In a verified target-language audio excerpt, identifies a plausible attitude and supports it with word choice, stress or emphasis, and a relevant intonation or voice-quality cue, compares an alternative interpretation, and marks uncertainty through annotated audio or AAC when the evidence is ambiguous."
      ]
    },
    {
      "id": "aivo.world-languages.10.notes-news-report",
      "title": "Check listening notes against another account",
      "description": "I can capture a report’s key facts and find where my notes need correction.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.10.notes-news-report"
      ],
      "prerequisites": [
        "aivo.world-languages.9.news-clip-details",
        "aivo.world-languages.9.realtime-note-taking"
      ],
      "evidenceStatements": [
        "Takes target-language or accessible symbol notes on an authentic report/lecture excerpt, compares the recorded facts with a partner’s independently made notes, and checks agreement or discrepancies by replaying relevant segments and corrects any unsupported note; pauses and AAC input are available."
      ]
    },
    {
      "id": "aivo.world-languages.10.purpose-audience-analysis",
      "title": "Connect a text’s choices to its intended reader",
      "description": "I can show how wording and content suggest who a text is addressing and why.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.10.purpose-audience-analysis"
      ],
      "prerequisites": [
        "aivo.world-languages.9.narrative-main-details",
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Reads a target-language editorial, advertisement, or review, infers its intended audience and purpose from specific language/content choices, and supports the inference with two cited examples while distinguishing an addressed audience from every possible reader."
      ]
    },
    {
      "id": "aivo.world-languages.10.track-story-plot",
      "title": "Trace the choices that turn a longer story",
      "description": "I can show how a character’s goal and a turning point change the direction of a narrative.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.10.track-story-plot"
      ],
      "prerequisites": [
        "aivo.world-languages.9.narrative-main-details",
        "aivo.world-languages.9.film-scene-storyline"
      ],
      "evidenceStatements": [
        "Reads a longer target-language story, constructs a sequence of major plot changes, links a character’s evidenced motive to a consequential choice, and checks an initial interpretation against later passages and confirms or revises it as the evidence warrants."
      ]
    },
    {
      "id": "aivo.world-languages.10.extended-anecdote",
      "title": "Maintain an anecdote while repairing its meaning",
      "description": "I can tell a longer experience and correct myself when a listener could misunderstand it.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.10.extended-anecdote"
      ],
      "prerequisites": [
        "aivo.world-languages.9.narrate-plans-paragraphs",
        "aivo.world-languages.9.compare-time-expression"
      ],
      "evidenceStatements": [
        "Presents an extended real or fictional target-language anecdote through speech or learner-generated AAC, maintains relationships across time references, and monitors for ambiguity or error and repairs any that arise without abandoning the narrative; revisions are judged for restored meaning, not speed."
      ]
    },
    {
      "id": "aivo.world-languages.10.structured-topic-presentation",
      "title": "Give evidence a clear place in a presentation",
      "description": "I can guide an audience from a topic question through evidence to a supported ending.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.10.structured-topic-presentation"
      ],
      "prerequisites": [
        "aivo.world-languages.9.cite-crosscurricular-sources",
        "aivo.world-languages.9.pitch-with-questions"
      ],
      "evidenceStatements": [
        "Delivers a target-language cultural/social presentation with a clear opening question, organized source-supported points, and a warranted closing through voice, sign, or AAC; visible source cues let listeners distinguish evidence from interpretation."
      ]
    },
    {
      "id": "aivo.world-languages.10.organized-topic-essay",
      "title": "Develop a topic through an evidence-bearing structure",
      "description": "I can make a written explanation progress from its purpose to a conclusion the evidence supports.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.10.organized-topic-essay"
      ],
      "prerequisites": [
        "aivo.world-languages.9.multiparagraph-narratives",
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Composes a target-language cultural/social essay with an orienting introduction, body sections using accurate source details, and a conclusion linked to the developed account; checks paragraph order and revises any placement that interrupts the explanation."
      ]
    },
    {
      "id": "aivo.world-languages.10.write-evaluative-review",
      "title": "Separate description from judgment in a review",
      "description": "I can tell a reader what something is like and why I would recommend it to a particular audience.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.10.write-evaluative-review"
      ],
      "prerequisites": [
        "aivo.world-languages.9.narrative-main-details",
        "aivo.world-languages.9.formal-email-register"
      ],
      "evidenceStatements": [
        "Writes a target-language review of supplied fictional media/app/venue material, separates factual description from evaluation, supports a recommendation with two specific features, and states a relevant limitation for the intended audience."
      ]
    },
    {
      "id": "aivo.world-languages.10.edit-script-errors",
      "title": "Make a defensible correction to another text",
      "description": "I can explain a written-form correction without changing the writer’s intended message.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.10.edit-script-errors"
      ],
      "prerequisites": [
        "aivo.world-languages.9.loanword-conventions",
        "aivo.world-languages.9.multiparagraph-narratives"
      ],
      "evidenceStatements": [
        "Using a consented or supplied anonymous target-script draft, flags spelling, mark, or character-choice problems, proposes reference-supported corrections, and explains the effect of each through annotation/AAC while retaining valid regional forms."
      ]
    },
    {
      "id": "aivo.world-languages.10.interpret-digital-shorthand",
      "title": "Read a compressed digital message in context",
      "description": "I can work out a short digital form without assuming it means the same thing everywhere.",
      "subject": "world_languages",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.10.interpret-digital-shorthand"
      ],
      "prerequisites": [
        "aivo.world-languages.9.loanword-conventions",
        "aivo.world-languages.10.purpose-audience-analysis"
      ],
      "evidenceStatements": [
        "In verified target-language message examples, expands two abbreviations or shorthand forms according to their context, explains a formatting convention’s communicative effect, and marks an ambiguous form that needs a clarification question."
      ]
    },
    {
      "id": "aivo.world-languages.11.compare-rhetorical-conventions",
      "title": "Explain two ways of making a formal message work",
      "description": "I can compare how writers or speakers guide an audience without ranking their languages.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.11.compare-rhetorical-conventions"
      ],
      "prerequisites": [
        "aivo.world-languages.10.purpose-audience-analysis",
        "aivo.world-languages.9.formal-email-register",
        "aivo.world-languages.9.compare-time-expression"
      ],
      "evidenceStatements": [
        "Compares a pair of formal written texts and a pair of speeches in the target and comparison languages, explaining a rhetorical move and a politeness choice in each pair; adapts one message for a stated audience and explains the evidence for the changes through text or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.11.global-issue-media",
      "title": "Add a perspective missing from the compared sources",
      "description": "I can show what another language’s reporting adds to the account I first encountered.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.11.global-issue-media"
      ],
      "prerequisites": [
        "aivo.world-languages.10.media-cultural-values",
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Compares dated target-language and home/comparison-language coverage of one global issue, traces a perspective present in the selected target sources but absent from the comparison set, and presents that bounded difference with citations without claiming all media in either language omit or share it."
      ]
    },
    {
      "id": "aivo.world-languages.11.analyze-cultural-art",
      "title": "Read an artwork within its documented context",
      "description": "I can connect artistic choices with a perspective while keeping my interpretation open to evidence.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.11.analyze-cultural-art"
      ],
      "prerequisites": [
        "aivo.world-languages.10.media-cultural-values",
        "aivo.world-languages.10.structured-topic-presentation"
      ],
      "evidenceStatements": [
        "Examines a sourced target-community artwork, song, or film, links two formal/content choices to a documented perspective in a target-language account, and distinguishes creator/participant testimony from the learner’s inference through cited text, speech, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.11.history-shapes-institutions",
      "title": "Test a claim about history’s present effects",
      "description": "I can explain how evidence connects an earlier event with a later institution or public attitude.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.11.history-shapes-institutions"
      ],
      "prerequisites": [
        "aivo.world-languages.9.cite-crosscurricular-sources",
        "aivo.world-languages.10.regional-diversity-explain"
      ],
      "evidenceStatements": [
        "Uses dated institutional, historical, and contrasting-perspective sources to evaluate how identified historical events influenced both a present-day institution and a documented public attitude in a named language community, identifying a supported mechanism and a limit for each influence rather than equating sequence with causation."
      ]
    },
    {
      "id": "aivo.world-languages.11.discuss-current-events",
      "title": "Keep an opinion exchange grounded in a source",
      "description": "I can discuss a recent report while separating what it says from what I think about it.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.11.discuss-current-events"
      ],
      "prerequisites": [
        "aivo.world-languages.10.spontaneous-familiar-conversation",
        "aivo.world-languages.10.notes-news-report"
      ],
      "evidenceStatements": [
        "With a verified, dated target-language news source, exchanges connected opinions with a partner through speech/text/AAC, cites a source detail for each main position, and asks a clarification when the partner’s inference goes beyond the report."
      ]
    },
    {
      "id": "aivo.world-languages.11.interview-fluent-speaker",
      "title": "Let an interview develop from real answers",
      "description": "I can use prepared questions and then follow an answer somewhere useful.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.11.interview-fluent-speaker"
      ],
      "prerequisites": [
        "aivo.world-languages.10.spontaneous-familiar-conversation"
      ],
      "evidenceStatements": [
        "Conducts a supervised, consented live/private-virtual interview with a fluent target-language partner, asks prepared questions and at least two answer-dependent follow-ups, and checks a summary with the partner through speech, text, or AAC; response time and breaks remain learner-controlled."
      ]
    },
    {
      "id": "aivo.world-languages.11.accent-register-differences",
      "title": "Follow meaning across documented speech varieties",
      "description": "I can understand a message while noticing that speakers may express it differently.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.11.accent-register-differences"
      ],
      "prerequisites": [
        "aivo.world-languages.10.detect-speaker-attitude",
        "aivo.world-languages.10.notes-news-report"
      ],
      "evidenceStatements": [
        "Listens to verified recordings on a studied topic from two named regional or register contexts, recovers each main message, and cites a documented sound or language-choice difference through playback/annotation/AAC; learner-selected rate, pause, and replay replace any near-natural-speed threshold."
      ]
    },
    {
      "id": "aivo.world-languages.11.interpret-debate-viewpoints",
      "title": "Separate positions and their support in extended audio",
      "description": "I can track what different speakers argue and how their reasons relate.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.11.interpret-debate-viewpoints"
      ],
      "prerequisites": [
        "aivo.world-languages.9.news-clip-details",
        "aivo.world-languages.10.detect-speaker-attitude"
      ],
      "evidenceStatements": [
        "From an authentic target-language debate/talk/documentary excerpt, maps at least two viewpoints with their supporting reasons, attributes each accurately, and distinguishes an explicit concession from a change of position through notes, diagrams, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.11.cite-text-evidence",
      "title": "Make a reading conclusion traceable",
      "description": "I can show exactly which parts of a challenging text support my interpretation.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.11.cite-text-evidence"
      ],
      "prerequisites": [
        "aivo.world-languages.10.track-story-plot",
        "aivo.world-languages.10.purpose-audience-analysis"
      ],
      "evidenceStatements": [
        "Reads an authentic target-language literary excerpt and press article, proposes a conclusion for each, cites the supporting lines or sections, and explains why a plausible alternative is less supported without claiming ambiguous wording has only one possible reading."
      ]
    },
    {
      "id": "aivo.world-languages.11.fact-opinion-bias",
      "title": "Distinguish a checkable claim from a stance",
      "description": "I can examine how a text’s selection and wording guide my judgment.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.11.fact-opinion-bias"
      ],
      "prerequisites": [
        "aivo.world-languages.10.purpose-audience-analysis",
        "aivo.world-languages.11.cite-text-evidence"
      ],
      "evidenceStatements": [
        "In authentic target-language reporting and commentary, separates verifiable claims from evaluative statements, identifies one evidence-supported framing or selection bias, and checks a factual claim against a supplied reliable source through annotation/AAC."
      ]
    },
    {
      "id": "aivo.world-languages.11.adapt-register-tone",
      "title": "Keep a message meaningful across audiences",
      "description": "I can change how I address people while preserving the information I need to convey.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.11.adapt-register-tone"
      ],
      "prerequisites": [
        "aivo.world-languages.10.structured-topic-presentation",
        "aivo.world-languages.11.compare-rhetorical-conventions"
      ],
      "evidenceStatements": [
        "Presents the same target-language message to a formal audience and peers through speech or learner-programmed AAC, changes verified address, phrasing, and delivery choices where appropriate, and explains which audience cue motivated each adaptation."
      ]
    },
    {
      "id": "aivo.world-languages.11.defend-researched-position",
      "title": "Respond to a challenge with evidence",
      "description": "I can support my position and revise it when a question reveals a limit.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.11.defend-researched-position"
      ],
      "prerequisites": [
        "aivo.world-languages.10.structured-topic-presentation",
        "aivo.world-languages.11.discuss-current-events",
        "aivo.world-languages.11.cite-text-evidence"
      ],
      "evidenceStatements": [
        "Presents a researched target-language position with traceable sources, answers an unpreviewed challenge using relevant evidence, and acknowledges a limitation or justified revision through speech/text/AAC without an immediate-response requirement."
      ]
    },
    {
      "id": "aivo.world-languages.11.creative-writing-piece",
      "title": "Make language carry an imaginative effect",
      "description": "I can choose a nonliteral expression that adds something to a scene, poem, or story.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.11.creative-writing-piece"
      ],
      "prerequisites": [
        "aivo.world-languages.9.multiparagraph-narratives",
        "aivo.world-languages.11.cite-text-evidence"
      ],
      "evidenceStatements": [
        "Creates a target-language literary piece through writing, typing, or AAC, uses a verified idiom or deliberately crafted figurative expression in a fitting context, and explains its intended effect without relying on an unexamined literal translation."
      ]
    },
    {
      "id": "aivo.world-languages.11.researched-report-citations",
      "title": "Write a report that keeps borrowed ideas traceable",
      "description": "I can connect sources in my own account while making their contributions clear.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.11.researched-report-citations"
      ],
      "prerequisites": [
        "aivo.world-languages.10.organized-topic-essay",
        "aivo.world-languages.11.cite-text-evidence",
        "aivo.world-languages.9.cite-crosscurricular-sources"
      ],
      "evidenceStatements": [
        "Composes a target-language report using at least three relevant sources, faithfully paraphrases selected findings, marks any necessary direct quotation, and provides traceable citations while explaining one agreement or difference among sources."
      ]
    },
    {
      "id": "aivo.world-languages.11.calligraphy-typography-sample",
      "title": "Connect a script style with its visible choices",
      "description": "I can show what makes a writing style recognizable and build a small example of it.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.11.calligraphy-typography-sample"
      ],
      "prerequisites": [
        "aivo.world-languages.10.edit-script-errors"
      ],
      "evidenceStatements": [
        "Uses verified exemplars to identify two distinctive features of a target-script calligraphic or typographic tradition, reproduces those features in a chosen short text through drawing, digital layout, or AAC-directed strokes, and attributes the model without claiming a sacred or restricted practice is open for imitation."
      ]
    },
    {
      "id": "aivo.world-languages.11.transcribe-spoken-passages",
      "title": "Represent heard language accurately in its script",
      "description": "I can check a written record against the sounds and words that were actually spoken.",
      "subject": "world_languages",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.11.transcribe-spoken-passages"
      ],
      "prerequisites": [
        "aivo.world-languages.9.realtime-note-taking",
        "aivo.world-languages.10.edit-script-errors",
        "aivo.world-languages.10.notes-news-report"
      ],
      "evidenceStatements": [
        "Transcribes a short target-language passage into its script using keyboard, handwriting, or AAC-directed symbol entry, controls chunk length and replay, then compares a doubtful word with the recording and a verified reference; automatic speech-to-text may not supply the assessed transcription."
      ]
    },
    {
      "id": "aivo.world-languages.12.capstone-community-project",
      "title": "Carry a language project through a useful outcome",
      "description": "I can work with a community partner to complete a language project and check what it accomplished.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.12.capstone-community-project"
      ],
      "prerequisites": [
        "aivo.world-languages.10.community-project-contribution",
        "aivo.world-languages.10.negotiate-group-plan"
      ],
      "evidenceStatements": [
        "With a consented target-language community partner, agrees on a bounded need and success criterion, completes a language-based project through accessible communication, and documents recipient feedback and observable outcomes; separates evidence of use from unsupported claims of wider impact."
      ]
    },
    // graph_local_entry_point: aivo.world-languages.8.set-proficiency-goal in k12w2-world-languages-k-8 provides relevant reflection experience; planning continued study or media use does not require a completed community project or interview.
    {
      "id": "aivo.world-languages.12.plan-lifelong-use",
      "title": "Turn continued language use into a workable plan",
      "description": "I can choose realistic places for the language in my life after school.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.12.plan-lifelong-use"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Builds a post-graduation language-use plan with two feasible study/media/community opportunities, specific access steps, a sustainable routine, and a fallback, then trials one chosen step through text/speech/AAC and checks feasibility and revises any impractical assumption."
      ]
    },
    {
      "id": "aivo.world-languages.12.extended-cultural-simulations",
      "title": "Keep adapting across a longer social situation",
      "description": "I can adjust my communication as a setting or relationship changes while respecting everyone’s boundaries.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.12.extended-cultural-simulations"
      ],
      "prerequisites": [
        "aivo.world-languages.11.adapt-register-tone",
        "aivo.world-languages.10.negotiate-group-plan",
        "aivo.world-languages.10.regional-diversity-explain"
      ],
      "evidenceStatements": [
        "Completes a multi-stage target-language simulation moving between formal and informal contexts, adapts verified address/register and optional gestures, checks a partner’s preference when uncertain, and repairs a mismatch through speech, text, or AAC without compulsory touch or eye contact."
      ]
    },
    {
      "id": "aivo.world-languages.12.insider-viewpoints-issue",
      "title": "Represent several participant accounts of an issue",
      "description": "I can explain how people within a community differ in their views of a current concern.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.12.insider-viewpoints-issue"
      ],
      "prerequisites": [
        "aivo.world-languages.11.global-issue-media",
        "aivo.world-languages.11.fact-opinion-bias",
        "aivo.world-languages.11.history-shapes-institutions"
      ],
      "evidenceStatements": [
        "Investigates a dated issue through at least three verified participant/community sources in the target language, compares their evidence and priorities, and reports agreement and disagreement without treating one identity or speaker as the community’s single voice."
      ]
    },
    {
      "id": "aivo.world-languages.12.debate-cultural-issue",
      "title": "Carry a reasoned disagreement across time",
      "description": "I can use what happened, what is happening, and what may happen to defend a position.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.12.debate-cultural-issue"
      ],
      "prerequisites": [
        "aivo.world-languages.11.discuss-current-events",
        "aivo.world-languages.11.defend-researched-position",
        "aivo.world-languages.9.compare-time-expression"
      ],
      "evidenceStatements": [
        "In a target-language partner debate on a researched cultural/social issue, develops a position with past evidence, present conditions, and a future implication, responds directly to a counterpoint, and checks the support for the claims and qualifies any that exceed the evidence through speech/text/AAC at the learner’s pace."
      ]
    },
    {
      "id": "aivo.world-languages.12.handle-transaction-complication",
      "title": "Repair an exchange when the expected option disappears",
      "description": "I can clarify a surprise problem and negotiate an alternative that meets the important need.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.12.handle-transaction-complication"
      ],
      "prerequisites": [
        "aivo.world-languages.9.solve-everyday-problem",
        "aivo.world-languages.10.negotiate-group-plan",
        "aivo.world-languages.10.spontaneous-familiar-conversation"
      ],
      "evidenceStatements": [
        "In an unpreviewed target-language transaction complication such as an unavailable item or changed departure, asks clarification questions, identifies the non-negotiable constraint, proposes and checks an alternative, and confirms the revised terms through speech/text/AAC."
      ]
    },
    {
      "id": "aivo.world-languages.12.infer-implied-meaning",
      "title": "Make an implied meaning accountable to context",
      "description": "I can explain what a speaker may mean beyond the literal words and show why.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.12.infer-implied-meaning"
      ],
      "prerequisites": [
        "aivo.world-languages.10.detect-speaker-attitude",
        "aivo.world-languages.11.interpret-debate-viewpoints",
        "aivo.world-languages.11.analyze-cultural-art"
      ],
      "evidenceStatements": [
        "Interprets a verified target-language film/interview excerpt containing an implication, humor, or cultural reference, supports the inference with language and context cues, checks relevant background information, and identifies a plausible uncertainty through annotated playback or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.12.outline-lecture-argument",
      "title": "Map an extended spoken case",
      "description": "I can show how a long recording builds its conclusion from claims and support.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.12.outline-lecture-argument"
      ],
      "prerequisites": [
        "aivo.world-languages.11.interpret-debate-viewpoints",
        "aivo.world-languages.10.notes-news-report"
      ],
      "evidenceStatements": [
        "Listens to an authentic target-language lecture/podcast in learner-controlled sections, builds an outline connecting main claims with evidence and conclusion, and evaluates whether the links are adequately supported, citing a relevant segment for a strength, weakness, or unstated connection through notes, a diagram, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.12.analyze-theme-tone",
      "title": "Explain how a text’s choices shape its larger meaning",
      "description": "I can connect a text’s recurring ideas and voice with a supported reading of its perspective.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.12.analyze-theme-tone"
      ],
      "prerequisites": [
        "aivo.world-languages.11.cite-text-evidence",
        "aivo.world-languages.11.analyze-cultural-art",
        "aivo.world-languages.11.fact-opinion-bias"
      ],
      "evidenceStatements": [
        "Analyzes an authentic target-language literary work and an essay; for each, traces a recurring idea across passages, supports a tone judgment with language choices, and relates a cultural perspective to verified context while allowing a reasoned alternative interpretation."
      ]
    },
    {
      "id": "aivo.world-languages.12.synthesize-multiple-sources",
      "title": "Build a conclusion from several accounts",
      "description": "I can answer a research question by showing where sources reinforce or limit each other.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.12.synthesize-multiple-sources"
      ],
      "prerequisites": [
        "aivo.world-languages.11.cite-text-evidence",
        "aivo.world-languages.11.fact-opinion-bias",
        "aivo.world-languages.11.researched-report-citations"
      ],
      "evidenceStatements": [
        "Uses at least three authentic target-language sources to answer a bounded question, organizes findings by issue rather than by source list, explains one corroboration and one consequential difference, and states a warranted conclusion with a remaining limit."
      ]
    },
    {
      "id": "aivo.world-languages.12.formal-talk-questions",
      "title": "Sustain a formal presentation through new questions",
      "description": "I can make a complex topic understandable and respond when an audience asks something I did not rehearse.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.12.formal-talk-questions"
      ],
      "prerequisites": [
        "aivo.world-languages.11.defend-researched-position",
        "aivo.world-languages.11.adapt-register-tone",
        "aivo.world-languages.12.synthesize-multiple-sources"
      ],
      "evidenceStatements": [
        "Delivers an extended formal target-language talk with a coherent structure and cited evidence through voice or learner-composed AAC, then addresses unpreviewed audience questions by answering, clarifying, or identifying what requires further checking; preparation and response pauses remain available."
      ]
    },
    {
      "id": "aivo.world-languages.12.perform-creative-work",
      "title": "Make a creative text’s intended effect audible or visible",
      "description": "I can shape the delivery of a creative piece so its language and expression work together.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.12.perform-creative-work"
      ],
      "prerequisites": [
        "aivo.world-languages.11.creative-writing-piece",
        "aivo.world-languages.11.adapt-register-tone",
        "aivo.world-languages.10.extended-anecdote"
      ],
      "evidenceStatements": [
        "Presents an original or appropriately attributed target-language poem, monologue, or digital story through voice, signs, or learner-programmed AAC/media, uses purposeful phrasing/emphasis, and checks key forms against a verified language model; synthesized delivery is not reported as unaided articulation."
      ]
    },
    {
      "id": "aivo.world-languages.12.persuasive-essay-rebuttal",
      "title": "Make an argument answer a serious objection",
      "description": "I can develop a written case that gives a fair challenge a reasoned response.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.12.persuasive-essay-rebuttal"
      ],
      "prerequisites": [
        "aivo.world-languages.10.organized-topic-essay",
        "aivo.world-languages.11.researched-report-citations",
        "aivo.world-languages.12.debate-cultural-issue"
      ],
      "evidenceStatements": [
        "Writes a target-language persuasive essay with a supported claim, accurately represented counterargument, and an evidence-based rebuttal, adapts register to the stated audience, and revises a passage that dismisses an objection without addressing its reason."
      ]
    },
    {
      "id": "aivo.world-languages.12.polish-extended-piece",
      "title": "Revise a substantial work for a particular reader",
      "description": "I can make an extended text clearer by checking its language, connections, and voice together.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.12.polish-extended-piece"
      ],
      "prerequisites": [
        "aivo.world-languages.11.researched-report-citations",
        "aivo.world-languages.10.edit-script-errors",
        "aivo.world-languages.11.compare-rhetorical-conventions"
      ],
      "evidenceStatements": [
        "Revises a substantial target-language draft in separate passes for meaning/accuracy, paragraph connections, and audience register, documents three consequential before/after decisions, and verifies uncertain forms with references rather than accepting automated corrections blindly."
      ]
    },
    {
      "id": "aivo.world-languages.12.compare-script-systems",
      "title": "Teach how writing systems encode language differently",
      "description": "I can use examples to explain why writing systems do not all package language in the same way.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.12.compare-script-systems"
      ],
      "prerequisites": [
        "aivo.world-languages.9.loanword-conventions"
      ],
      "evidenceStatements": [
        "Builds an accessible mini-lesson comparing verified target-script examples with alphabetic, syllabic, and meaning-linked examples, identifies what selected signs encode, and explains a mixed feature rather than assigning every script one pure category or a ranking of advancement."
      ]
    },
    {
      "id": "aivo.world-languages.12.publication-ready-text",
      "title": "Prepare two written forms for their intended settings",
      "description": "I can make a formal text and a creative text ready for the readers they are meant to reach.",
      "subject": "world_languages",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.12.publication-ready-text"
      ],
      "prerequisites": [
        "aivo.world-languages.12.polish-extended-piece",
        "aivo.world-languages.11.calligraphy-typography-sample",
        "aivo.world-languages.11.creative-writing-piece"
      ],
      "evidenceStatements": [
        "Produces a formal and a creative target-script work with checked spelling/character choice, applicable marks, readable layout, and context-fitting typography, then verifies each against its supplied publication brief through accessible editing controls; preparation does not require public posting."
      ]
    },
  ],
};
