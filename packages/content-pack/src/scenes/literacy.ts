import type { SceneSpecInput } from "../scene-spec.js";

const strokes: Array<{ id: string; label: string; path: [number, number][] }> = [
  { id: "first", label: "First stroke", path: [[18, 20], [82, 20]] },
  { id: "second", label: "Second stroke", path: [[50, 22], [50, 82]] },
];

export const LITERACY_SCENE_INPUTS: SceneSpecInput[] = [
  {
    sceneId: "literacy-compose-sentence-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.writing.k.w.1", title: "Build a sentence", primitive: "order",
    bandActivity: {
      kind: "compose", lang: "en", describe: "Choose words to build a sentence.", mode: "sentence",
      tokens: [{ id: "birds", text: "Birds" }, { id: "can", text: "can" }, { id: "fly", text: "fly." }],
    },
    prompt: "Put the words in order to tell what birds can do.", answer: { kind: "sequence", accept: [["birds", "can", "fly"]] }, scaffolds: [],
  },
  {
    sceneId: "literacy-compose-dictate-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.writing.k.w.1", title: "Say it, then write it", primitive: "ink",
    bandActivity: {
      kind: "compose", lang: "en", mode: "dictate",
      board: [{ id: "i", label: "I", glyph: "I" }, { id: "see", label: "see", glyph: "👀" }, { id: "sun", label: "sun", glyph: "☀️" }],
    },
    prompt: "Use the word board or type a sentence about what you see.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-compose-revise-68", tutor: "sage", band: "6-8", theme: "sage-world",
    skill: "ccss.writing.1.w.5", title: "Strengthen a sentence", primitive: "order",
    bandActivity: {
      kind: "compose", lang: "en", mode: "revise", base: "The plant grew.",
      dimensions: [{
        id: "detail", label: "Choose a useful detail", feedback: "Add a specific observation.",
        sentenceId: "plant", options: [{ id: "light", text: "toward the bright window" }, { id: "quick", text: "very quickly" }],
      }],
    },
    prompt: "Choose a detail that helps the reader picture the plant.", answer: { kind: "assignments", accept: { detail: ["light"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-compose-revise-912", tutor: "sage", band: "9-12", theme: "sage-world",
    skill: "ccss.writing.11.w.5", title: "Revise for precision", primitive: "order",
    bandActivity: {
      kind: "compose", lang: "en", mode: "revise", base: "The policy affected people.",
      dimensions: [{
        id: "precision", label: "Choose the more precise revision", feedback: "Name the effect and who experienced it.",
        sentenceId: "policy", options: [{ id: "precise", text: "The policy reduced evening bus service for rural residents." }, { id: "vague", text: "The policy changed many things." }],
      }],
    },
    prompt: "Select the revision that gives readers precise information.", answer: { kind: "assignments", accept: { precision: ["precise"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-organizer-story-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.writing.k.w.1", title: "Plan a story", primitive: "manipulate",
    bandActivity: {
      kind: "organizer", lang: "en", template: "story-plan", layout: "columns",
      passages: [{ id: "seed", title: "Story seed", text: "A lost puppy finds its way home." }],
      slots: [{ id: "beginning", label: "Beginning" }, { id: "ending", label: "Ending" }],
      cards: [{ id: "search", text: "The family searches the park." }, { id: "home", text: "The puppy follows a familiar path home." }],
    },
    prompt: "Place each story event where it belongs.", answer: { kind: "assignments", accept: { beginning: ["search"], ending: ["home"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-organizer-essay-68", tutor: "sage", band: "6-8", theme: "sage-world",
    skill: "ccss.writing.1.w.5", title: "Organize an explanation", primitive: "manipulate",
    bandActivity: {
      kind: "organizer", lang: "en", template: "paragraph", layout: "outline",
      slots: [{ id: "claim", label: "Claim" }, { id: "evidence", label: "Evidence" }, { id: "text", label: "Explain in your own words", kind: "text" }],
      cards: [{ id: "claim-card", text: "Shade trees make sidewalks cooler." }, { id: "evidence-card", text: "The pavement under trees warmed less at noon." }],
    },
    prompt: "Sort the claim and evidence, then write how the evidence supports the claim.", answer: { kind: "assignments", accept: { claim: ["claim-card"], evidence: ["evidence-card"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-organizer-research-912", tutor: "sage", band: "9-12", theme: "sage-world",
    skill: "ccss.writing.11.w.5", title: "Build a research outline", primitive: "manipulate",
    bandActivity: {
      kind: "organizer", lang: "en", template: "research", layout: "outline",
      passages: [{ id: "source", title: "Field notes", source: "City garden survey", text: "Plots with compost retained more moisture after dry weeks." }],
      slots: [{ id: "evidence", label: "Evidence" }, { id: "reasoning", label: "Reasoning" }],
      cards: [{ id: "data", text: "Composted plots stayed moist during dry weeks." }, { id: "inference", text: "Compost may help gardens withstand dry weather." }],
    },
    prompt: "Separate the observation from the inference it supports.", answer: { kind: "assignments", accept: { evidence: ["data"], reasoning: ["inference"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-trace-latin-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.writing.k.w.1", title: "Trace a line", primitive: "ink",
    bandActivity: { kind: "trace", lang: "en", glyph: "I", script: "latin", direction: "ltr", strokes: [strokes[0]!] },
    prompt: "Watch the line, then trace the letter.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-trace-cjk-68", tutor: "lingua", band: "6-8", theme: "lingua-world",
    skill: "actfl.nl.com.greet", title: "Trace a character", primitive: "order",
    bandActivity: { kind: "trace", lang: "ja", glyph: "二", script: "cjk", direction: "ltr", strokes },
    prompt: "Choose the stroke order for this character.", answer: { kind: "sequence", accept: [["first", "second"]] }, scaffolds: [],
  },
  {
    sceneId: "literacy-trace-arabic-68", tutor: "lingua", band: "6-8", theme: "lingua-world",
    skill: "actfl.nl.com.greet", title: "Follow the Arabic stroke", primitive: "ink",
    bandActivity: { kind: "trace", lang: "ar", glyph: "ا", script: "arabic", direction: "rtl", strokes: [{ id: "down", label: "Downward stroke", path: [[60, 15], [60, 85]] }] },
    prompt: "Follow the stroke from top to bottom.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-trace-cjk-912", tutor: "lingua", band: "9-12", theme: "lingua-world",
    skill: "actfl.nl.com.greet", title: "Trace a character with care", primitive: "order",
    bandActivity: { kind: "trace", lang: "ja", glyph: "三", script: "cjk", direction: "ltr", strokes: [
      { id: "top", label: "Top stroke", path: [[20, 25], [80, 25]] },
      { id: "middle", label: "Middle stroke", path: [[20, 50], [80, 50]] },
      { id: "bottom", label: "Bottom stroke", path: [[20, 75], [80, 75]] },
    ] },
    prompt: "Choose the conventional stroke order for this character.", answer: { kind: "sequence", accept: [["top", "middle", "bottom"]] }, scaffolds: [],
  },
  {
    sceneId: "literacy-soundbox-segment-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.ela.k.rf.2", title: "Hear the sounds", primitive: "manipulate",
    bandActivity: { kind: "soundbox", lang: "en", mode: "segment", word: "cat", boxes: 3, tiles: [{ id: "c", text: "c", say: "/k/" }, { id: "a", text: "a", say: "/ă/" }, { id: "t", text: "t", say: "/t/" }] },
    prompt: "Move each sound into a box.", answer: { kind: "sequence", accept: [["c", "a", "t"]] }, scaffolds: [],
  },
  {
    sceneId: "literacy-reader-print-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.ela.k.rf.3", title: "Read a word", primitive: "order",
    bandActivity: { kind: "reader", lang: "en", mode: "print", title: "Sun", lines: [[{ id: "sun", text: "sun" }, { id: "is", text: "is" }, { id: "up", text: "up." }]] },
    prompt: "Tap a word to hear it.", answer: { kind: "choice", options: ["sun", "up"], correct: "sun" }, scaffolds: [],
  },
  {
    sceneId: "literacy-reader-decodable-es-68", tutor: "lingua", band: "6-8", theme: "lingua-world",
    skill: "ccss.ela.2.rf.4", title: "Leer una historia breve", primitive: "order",
    bandActivity: { kind: "reader", lang: "es-ES", mode: "decodable", title: "El sol", lines: [[{ id: "el", text: "El" }, { id: "sol", text: "sol" }], [{ id: "da", text: "da" }, { id: "luz", text: "luz." }]] },
    prompt: "Lee las palabras en español.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-reader-culture-912", tutor: "lingua", band: "9-12", theme: "lingua-world",
    skill: "actfl.nl.cultures.product", title: "Culture notes", primitive: "order",
    bandActivity: { kind: "reader", lang: "es-ES", mode: "culture", title: "Un saludo", lines: [[{ id: "hola", text: "Hola" }, { id: "a", text: "amiga." }]], notes: [{ id: "greeting", title: "A warm greeting", body: "The words and gestures used for greetings vary across communities." }] },
    prompt: "Read and explore the culture note.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-annotate-context-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.ela.k.rl.1", title: "Find a context clue", primitive: "manipulate",
    bandActivity: { kind: "annotate", lang: "en", mode: "context-clue", passages: [{ id: "clue", title: "A clue in the sentence", sentences: [{ id: "context", text: "Mina wore a coat because the air was chilly." }, { id: "meaning", text: "Chilly means a little cold." }] }], tags: [{ id: "clue", label: "Context clue" }, { id: "meaning", label: "Meaning" }] },
    prompt: "Tag the clue and the meaning.", answer: { kind: "assignments", accept: { context: ["clue"], meaning: ["meaning"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-annotate-theme-68", tutor: "sage", band: "6-8", theme: "sage-world",
    skill: "ccss.ela.3.rl.2", title: "Explore a theme", primitive: "manipulate",
    bandActivity: { kind: "annotate", lang: "en", mode: "theme", passages: [{ id: "theme", sentences: [{ id: "choice", text: "Jules shared the last seat with a new student." }, { id: "storm", text: "Rain tapped against the windows." }] }], tags: [{ id: "theme", label: "Theme evidence" }, { id: "detail", label: "Setting detail" }] },
    prompt: "Mark the sentence that supports a theme.", answer: { kind: "assignments", accept: { choice: ["theme"] }, allowExtra: true }, scaffolds: [],
  },
  {
    sceneId: "literacy-annotate-literary-912", tutor: "sage", band: "9-12", theme: "sage-world",
    skill: "ccss.ela.rl.9-10.4", title: "Layer literary analysis", primitive: "manipulate",
    bandActivity: { kind: "annotate", lang: "en", mode: "literary", layers: true, passages: [{ id: "poem", title: "Original poem", sentences: [{ id: "image", text: "The streetlights stitched gold across the rain." }, { id: "voice", text: "I kept walking, carrying the quiet home." }] }], tags: [{ id: "imagery", label: "Imagery" }, { id: "voice", label: "Speaker" }] },
    prompt: "Annotate the imagery and speaker.", answer: { kind: "assignments", accept: { image: ["imagery"], voice: ["voice"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-listen-pick-k5", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "ccss.ela.k.rf.2", title: "Listen and choose", primitive: "order",
    bandActivity: { kind: "listen", lang: "en", mode: "pick", say: "Find the moon.", speeds: true, options: [{ id: "moon", label: "Moon", glyph: "○" }, { id: "sun", label: "Sun", glyph: "●" }] },
    prompt: "Listen, then choose the picture.", answer: { kind: "choice", options: ["moon", "sun"], correct: "moon" }, scaffolds: [],
  },
  {
    sceneId: "literacy-listen-minimal-68", tutor: "sage", band: "6-8", theme: "sage-world",
    skill: "ccss.ela.k.rf.2", title: "Listen for the difference", primitive: "order",
    bandActivity: { kind: "listen", lang: "en", mode: "minimal-pair", say: "ship", options: [{ id: "ship", label: "ship" }, { id: "sheep", label: "sheep" }] },
    prompt: "Listen carefully and choose the word.", answer: { kind: "choice", options: ["ship", "sheep"], correct: "ship" }, scaffolds: [],
  },
  {
    sceneId: "literacy-listen-match-es-912", tutor: "lingua", band: "9-12", theme: "lingua-world",
    skill: "actfl.nl.interp.menu", title: "Escucha y relaciona", primitive: "manipulate",
    bandActivity: { kind: "listen", lang: "es-ES", mode: "match", say: "Relaciona cada palabra con su dibujo.", left: [{ id: "gato", label: "gato" }, { id: "sol", label: "sol" }], options: [{ id: "gato-picture", label: "gato", glyph: "◆" }, { id: "sol-picture", label: "sol", glyph: "●" }] },
    prompt: "Escucha y relaciona cada palabra.", answer: { kind: "assignments", accept: { gato: ["gato-picture"], sol: ["sol-picture"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-rehearse-mirror-k5", tutor: "echo", band: "k5", theme: "echo-world",
    skill: "asha.early.vocab.core", title: "Practice a greeting", primitive: "order",
    bandActivity: { kind: "rehearse", lang: "en", mode: "mirror", model: { text: "Hi, how are you?", cue: "Listen to a friendly greeting." }, checklist: [{ id: "look", label: "I looked toward my partner." }, { id: "greet", label: "I practiced a greeting." }] },
    prompt: "Practice the greeting in your own way.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-rehearse-retell-k5", tutor: "echo", band: "k5", theme: "echo-world",
    skill: "asha.early.narrate.event", title: "Retell a small story", primitive: "order",
    bandActivity: { kind: "rehearse", lang: "en", mode: "retell", pictures: [{ id: "seed", label: "Plant a seed", glyph: "🌱" }, { id: "water", label: "Water the seed", glyph: "💧" }, { id: "sprout", label: "See a sprout", glyph: "🌿" }], checklist: [{ id: "beginning", label: "I shared what happened first." }, { id: "ending", label: "I shared what happened last." }] },
    prompt: "Put the picture ideas in order, then retell the story.", answer: { kind: "sequence", accept: [["seed", "water", "sprout"]] }, scaffolds: [],
  },
  {
    sceneId: "literacy-rehearse-present-912", tutor: "echo", band: "9-12", theme: "echo-world",
    skill: "asha.school.narr.expos", title: "Practice a short presentation", primitive: "order",
    bandActivity: { kind: "rehearse", lang: "en", mode: "present", model: { text: "Today I will share one idea and a detail that supports it.", cue: "Model a clear opening." }, checklist: [{ id: "opening", label: "I introduced my main idea." }, { id: "detail", label: "I added a supporting detail." }, { id: "pace", label: "I used a pace that felt comfortable." }] },
    prompt: "Practice sharing an idea at your own pace.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-rehearse-interview-912", tutor: "echo", band: "9-12", theme: "echo-world",
    skill: "asha.speech.9.audience", title: "Practice an interview answer", primitive: "order",
    bandActivity: { kind: "rehearse", lang: "en", mode: "interview", model: { text: "I enjoy solving problems because I like testing different ideas.", cue: "Listen to one way to answer with a reason." }, checklist: [{ id: "answer", label: "I answered the question." }, { id: "reason", label: "I shared a reason or example." }] },
    prompt: "Practice an answer that sounds like you.", answer: { kind: "none" }, scaffolds: [],
  },
  {
    sceneId: "literacy-converse-turns-68", tutor: "echo", band: "6-8", theme: "echo-world",
    skill: "asha.early.convo.turn", title: "Take turns in a conversation", primitive: "manipulate",
    bandActivity: { kind: "converse", lang: "en", mode: "turns", partner: { name: "Jordan" }, goal: "Ask a question and build on your partner's idea.", turns: [
      { id: "question", line: "I like the new garden. What would you plant?", options: [{ id: "ask", text: "I would plant herbs. What would you choose?" }, { id: "share", text: "I would plant herbs because they smell nice." }] },
      { id: "follow-up", line: "I would choose tomatoes.", options: [{ id: "follow", text: "What do tomatoes need to grow?" }, { id: "connect", text: "Tomatoes need sun, like many herbs." }] },
    ] },
    prompt: "Choose a reply for each turn.", answer: { kind: "assignments", accept: { question: ["ask"], "follow-up": ["follow"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-converse-conversation-fr-68", tutor: "lingua", band: "6-8", theme: "lingua-world",
    skill: "actfl.il.inters.10", title: "Parler avec politesse", primitive: "manipulate",
    bandActivity: { kind: "converse", lang: "fr-FR", mode: "conversation", partner: { name: "Camille" }, goal: "Utilise une formule polie pour demander et remercier.", turns: [
      { id: "request", line: "Bonjour ! Tu voudrais un jus ou de l'eau ?", options: [{ id: "polite-juice", text: "Un jus, s'il vous plaît." }, { id: "juice", text: "Un jus." }] },
      { id: "thanks", line: "Voilà ton jus.", options: [{ id: "polite-thanks", text: "Merci beaucoup !" }, { id: "thanks", text: "Merci." }] },
    ] },
    prompt: "Choisis une réponse pour chaque tour.", answer: { kind: "assignments", accept: { request: ["polite-juice"], thanks: ["polite-thanks"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-listen-match-es-k5", tutor: "lingua", band: "k5", theme: "lingua-world",
    skill: "actfl.nl.interp.menu", title: "Escucha y relaciona", primitive: "manipulate",
    bandActivity: { kind: "listen", lang: "es-ES", mode: "match", say: "Relaciona cada palabra con su dibujo.", left: [{ id: "gato", label: "gato" }, { id: "sol", label: "sol" }], options: [{ id: "cat", label: "gato", glyph: "🐈" }, { id: "sun", label: "sol", glyph: "☀️" }] },
    prompt: "Escucha y relaciona las palabras.", answer: { kind: "assignments", accept: { gato: ["cat"], sol: ["sun"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-organizer-timeline-tense-68", tutor: "lingua", band: "6-8", theme: "lingua-world",
    skill: "actfl.nl.com.ask", title: "Ordenar una historia", primitive: "manipulate",
    bandActivity: { kind: "organizer", lang: "es-ES", template: "timeline", layout: "line", slots: [{ id: "ayer", label: "Ayer" }, { id: "hoy", label: "Hoy" }], cards: [{ id: "fui", text: "Ayer fui al mercado." }, { id: "voy", text: "Hoy voy al mercado." }] },
    prompt: "Coloca cada frase junto al momento correcto.", answer: { kind: "assignments", accept: { ayer: ["fui"], hoy: ["voy"] }, allowExtra: false }, scaffolds: [],
  },
  {
    sceneId: "literacy-compose-sentence-es-912", tutor: "lingua", band: "9-12", theme: "lingua-world",
    skill: "actfl.il.present.10", title: "Construir una frase", primitive: "order",
    bandActivity: { kind: "compose", lang: "es-ES", mode: "sentence", tokens: [{ id: "me", text: "Me" }, { id: "gusta", text: "gusta" }, { id: "aprender", text: "aprender." }] },
    prompt: "Ordena las palabras para formar una frase.", answer: { kind: "sequence", accept: [["me", "gusta", "aprender"]] }, scaffolds: [],
  },
];
