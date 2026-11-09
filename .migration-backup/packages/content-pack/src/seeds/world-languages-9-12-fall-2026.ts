/**
 * Original Spanish practice, Novice High through Intermediate Mid.
 * Grade labels select graph objectives. They do not assign a proficiency
 * rating. The curriculum owner's PR review is the review of record.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, DifficultyLevel, Rubric } from "../types.js";

const exchange = "actfl.nh.inters.9";
const simpleText = "actfl.il.interp.10";
const connectedText = "actfl.im.interp.11";
const present = "actfl.im.present.12";
const date = "2026-11-06T00:00:00Z";

function planningBoard(
  id: string, title: string, headings: readonly [string, string, string], footer: string,
): Asset {
  const cells = headings.map((heading, index) => {
    const x = 16 + 190 * index;
    return `<rect x='${x}' y='42' width='174' height='83' rx='6' fill='#eef4f8' stroke='#35546c'/>
      <text x='${x + 87}' y='66' text-anchor='middle' font-weight='bold'>${heading}</text>
      <path d='M${x + 12} 86h150m-150 20h150' stroke='#648095'/>`;
  }).join("");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 588 162'>
      <rect width='588' height='162' fill='#fafcfe'/>
      <g font-family='sans-serif' font-size='14' fill='#173044'>
        <text x='16' y='25' font-size='18' font-weight='bold'>${title}</text>
        ${cells}<text x='16' y='148'>${footer}</text>
      </g></svg>`,
    alt: `${title}. Three empty planning boxes labeled ${headings.join(", ")}. ${footer}`,
  };
}
const exchangeBoard = planningBoard("spanish-exchange-board", "Plan de conversación",
  ["Mi pregunta", "Dato nuevo", "Mi respuesta"], "Escucha el dato nuevo antes de confirmar.");
const gistBoard = planningBoard("spanish-main-details", "Lectura breve",
  ["Idea principal", "Detalle 1", "Detalle 2"], "Comprueba cada detalle en el aviso.");
const conditionBoard = planningBoard("spanish-condition-board", "Conectar las ideas",
  ["Qué cambia", "Condición", "Consecuencia"], "Relaciona las partes del texto antes de elegir.");
const presentationBoard = planningBoard("spanish-presentation-board", "Presentación breve",
  ["Tema y propósito", "Detalles conectados", "Recomendación"], "Usa detalles concretos y explica tu elección.");

type Cues = readonly [supported: string, low: string, nonverbal: string, tactile: string];
type Dimension = readonly [id: string, description: string, emerging: string, developing: string, secure: string];
type SelectionPhase = "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";

function rubric(...dimensions: Dimension[]): Rubric {
  return { criteria: dimensions.map(([id, description, emerging, developing, secure]) => ({
    id, description,
    levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  })) };
}

function fullPrompt(source: string, cue: string): string {
  return `${source}\n\n${cue}`;
}

function access(source: string, [supported, low, nonverbal, tactile]: Cues): NonNullable<Activity["adaptations"]> {
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: fullPrompt(source, supported), responseMode: "selection",
        supports: ["keep the complete Spanish source available", "replay or reread one segment on request"],
      },
      LOW_VERBAL: {
        prompt: fullPrompt(source, low), responseMode: "selection",
        supports: ["short action cues with unchanged source language", "allow a whole-option choice without speech"],
      },
      NON_VERBAL: {
        prompt: fullPrompt(source, nonverbal), responseMode: "selection",
        supports: ["fixed option order", "partner-assisted scan with the learner's agreed confirmation signal"],
      },
      PRE_SYMBOLIC: {
        prompt: fullPrompt(source, `Facilitator: ${tactile}`), responseMode: "selection",
        supports: ["large sturdy boards with attached tactile dividers", "read every alternative equally and wait for an intentional signal"],
      },
    },
  };
}

interface Stimulus {
  id: string;
  skillId: string;
  title: string;
  source: string;
  prompt: string;
  asset: Asset;
  family: string;
}

function model(item: Stimulus, phase: "instruction" | "guided_practice" | "reteach", cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, type: "narration", phase, difficulty: "intro",
    prompt: fullPrompt(item.source, item.prompt), assetRefs: [item.asset.id], tags: [`context:${item.family}`],
    adaptations: access(fullPrompt(item.source, item.prompt), cues),
    evidenceClaim: { demand: "unscored_expression", note: "Follow a modeled Spanish task and indicate which part to revisit." },
  };
}

interface ChoiceTask extends Stimulus {
  phase: SelectionPhase;
  options: readonly [string, string, string];
  key: 0 | 1 | 2;
  note: string;
  difficulty?: DifficultyLevel;
  rubric?: Rubric;
}

function select(item: ChoiceTask, cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title,
    type: item.phase === "summative" ? "tap" : "multiple_choice",
    phase: item.phase, difficulty: item.difficulty ?? "core",
    prompt: fullPrompt(item.source, item.prompt), assetRefs: [item.asset.id], tags: [`context:${item.family}`],
    choices: item.options.map((label, index) => ({ id: `option-${index + 1}`, label, correct: index === item.key })),
    adaptations: access(item.source, cues),
    ...(item.rubric ? { rubric: item.rubric } : {}),
    evidenceClaim: { demand: "recognition", note: item.note },
  };
}

function respond(
  item: Stimulus, phase: "independent_practice" | "summative",
  supported: string, scoring: Rubric, note: string,
): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, type: "voice", phase, difficulty: "core",
    prompt: fullPrompt(item.source, item.prompt), freeForm: true, rubric: scoring,
    assetRefs: [item.asset.id], tags: [`context:${item.family}`],
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: fullPrompt(item.source, supported), responseMode: "verbal",
        supports: ["allow planning on the blank board", "repeat the unchanged Spanish input without composing the response"],
      } },
    },
    evidenceClaim: { demand: "cued_formulation", note },
  };
}

const workshop = "Original fictional Spanish role-play. You want to attend a repair workshop on Saturday. You can arrive at 11:00 but not 10:00. Start by asking about a Saturday workshop. The facilitator replies in Spanish, ‘Sí, hay un taller el sábado a las diez.’ Your next turn should explain your availability and ask about a later time. If you ask about 11:00, the partner replies, ‘También hay uno a las once en la sala dos.’ Confirm the time and ask or confirm the room before ending.";
const workshopCandidates = workshop + " Turn A: ‘No puedo a las diez. ¿Hay un taller a las once?’ Turn B: ‘Sí, perfecto, a las diez.’ Turn C: ‘¿De qué color es la puerta?’";
const radioNotice = "Original fictional notice. «Esta semana el taller de radio del centro juvenil cambia de lugar. El jueves empieza a las cinco y media de la tarde en la biblioteca, porque hay obras en el centro. No hace falta inscribirse de nuevo. Trae tus auriculares. Si no puedes llegar a tiempo, avisa al equipo antes de las cuatro de la tarde. La próxima semana volveremos al centro juvenil.»";
const gardenNotice = "Original fictional notice. «El sábado, el huerto vecinal tendrá una recogida escalonada de plantas. Quienes reservaron recibirán un mensaje con una franja de quince minutos entre las diez y las doce. Deben venir durante ese periodo para evitar una cola larga. Quienes no reservaron pueden visitar el huerto después de las doce y recoger las plantas que queden. La entrada al huerto sigue siendo gratuita. Si una persona con reserva no puede venir, puede pedir a otra que lleve el mensaje. Así no pierde su turno. El equipo pide que nadie llegue antes de su franja, aunque el huerto ya esté abierto.»";
const studyOptions = "Original fictional planning card. Present in Spanish to a classmate choosing a place to study after lessons. Biblioteca Norte opens until 19:00, has quiet tables, and is a ten-minute walk from school. Sala del Centro opens until 20:00, allows group discussion, and is a twenty-minute bus ride away. Both have free entry. Your classmate wants to discuss a project with two friends and can stay until 18:30.";

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-9-12-fall-2026",
  title: "Lingua Spanish: Grades 9–12",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "9",
  skillGraphRefs: ["actfl-world-languages-7-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 8000 },
  levelAdaptations: {
    STANDARD: {
      description: "Practice Spanish exchanges at Novice High, interpretation at Intermediate Low and Mid, and a connected presentation at Intermediate Mid.",
      supports: ["original Spanish input with contextual details", "blank planning boards"], responseModes: ["selection", "verbal"],
    },
    SUPPORTED: {
      description: "Review one input segment at a time before formulating a Spanish response or explaining a reading.",
      supports: ["optional reread and replay", "empty frames for organizing meaning"], responseModes: ["selection", "verbal"],
    },
    LOW_VERBAL: {
      description: "Interpret the same Spanish input and select a complete communicative option. Record recognition separately from production.",
      supports: ["short action cues", "stable labels linked to complete candidate texts"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Use a gaze, point, or partner scan to choose a Spanish response, interpretation, or presentation plan.",
      supports: ["fixed choice order", "unhurried confirmation"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator pairs the full Spanish input with large tactile planners and reads every complete alternative neutrally.",
      supports: ["attached textures on large fixed panels", "intentional individual access signals"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [exchangeBoard, gistBoard, conditionBoard, presentationBoard],
  activities: [
    // Grade 9, Novice High interpersonal practice.
    model({
      id: "wl912-exchange-model", skillId: exchange, title: "Use the partner's new information",
      asset: exchangeBoard, family: "workshop-arrangements", source: workshop,
      prompt: "Model the first question, ‘¿Hay un taller de reparación el sábado?’ After hearing the ten o'clock offer, add your constraint and ask a relevant follow-up, ‘No puedo a las diez. ¿Hay uno a las once?’ The new information changes the next turn. End by confirming ‘A las once, en la sala dos. Gracias.’",
    }, "instruction", [
      "Follow the first question, the partner's reply, and the revised request in separate boxes. Model the final confirmation.",
      "Ask about Saturday. Listen to ten o'clock. Explain the time problem and ask about eleven. Confirm the new details.",
      "Follow the question, new information, and confirmation on the planner. Signal a turn you want to hear again.",
      "Read the role card and model each Spanish turn on three large panels. Pause after the new time so the learner can request that part again.",
    ]),
    model({
      id: "wl912-exchange-worked", skillId: exchange, title: "Work through a reply that changes the agreement",
      asset: exchangeBoard, family: "workshop-arrangements",
      source: "Separate worked Spanish exchange. You want a ceramics session on Sunday and can arrive at 17:00. The first session offered is 16:00. A later session is available at 17:00 in room six.",
      prompt: "Model the request, ‘¿Hay un taller de cerámica el domingo?’ The partner answers, ‘Sí, a las cuatro de la tarde.’ Explain the conflict and ask a follow-up, ‘No puedo llegar a las cuatro. ¿Hay uno a las cinco?’ The partner supplies the new agreement, ‘Sí, a las cinco en la sala seis.’ Confirm, ‘Entonces, el domingo a las cinco de la tarde en la sala seis. Gracias.’ The follow-up responds to the offered time, and the confirmation uses the latest reply rather than repeating the unusable first offer.",
    }, "guided_practice", [
      "Read each Spanish turn in order. Pause where the availability changes the next question, then compare the two offered times.",
      "Follow request, changed-time question, and final confirmation. Revisit how the last reply changes what you confirm.",
      "Keep the original offer and final agreement on separate fixed panels. Follow the Spanish turns and signal one to replay.",
      "Read the complete exchange and reasoning in short turns. Model each on a large planner, with the first offer and confirmed agreement in different places. Pause for the learner's repeat signal.",
    ]),
    select({
      id: "wl912-exchange-guided", skillId: exchange, title: "Choose a follow-up that solves the time problem",
      asset: exchangeBoard, family: "workshop-arrangements", phase: "guided_practice", difficulty: "intro",
      source: workshopCandidates,
      prompt: "After the partner offers ten o'clock, which turn explains your availability and asks for a usable alternative?",
      options: ["Turn A", "Turn B", "Turn C"], key: 0,
      note: "Recognizes a relevant next turn in a Spanish exchange. An actual exchange is observed separately.",
    }, [
      "Compare your arrival time with the offer. Choose the turn that both explains the conflict and asks about the later session.",
      "You can arrive at eleven. Pick the follow-up to the ten o'clock offer.",
      "Read the offered time and the role constraint. Scan all complete turns and confirm one choice.",
      "Place the role availability on a large fixed card. Read the offer and each candidate equally. Let the learner select a complete follow-up.",
    ]),
    select({
      id: "wl912-exchange-practice", skillId: exchange, title: "Confirm a newly supplied meeting place",
      asset: exchangeBoard, family: "workshop-arrangements", phase: "independent_practice",
      source: "Original fictional exchange. You have agreed on a library meeting at 16:00. Partner: «La sala tres está ocupada. Nos vemos en la sala cinco, a la misma hora.» Reply A: «Entonces, a las cinco en la sala tres.» Reply B: «De acuerdo, a las cuatro en la sala cinco.» Reply C: «Perfecto, mañana en la sala tres.»",
      prompt: "Which reply takes up the changed room while preserving the agreed time?",
      options: ["Reply A", "Reply B", "Reply C"], key: 1,
      note: "Recognizes a confirmation that responds to a partner's correction.",
    }, [
      "Decide what changed and what stayed the same. Pick the confirmation with both details correct.",
      "Time stays 16:00. Room changes. Pick the accurate confirmation.",
      "Ask which reply keeps the time and uses the newly supplied room. Read each complete reply neutrally.",
      "Use the two fixed planner sections for previous agreement and new information. Read all replies without pointing to the matching section.",
    ]),
    respond({
      id: "wl912-exchange-roleplay", skillId: exchange, title: "Complete a short arrangement in Spanish",
      asset: exchangeBoard, family: "workshop-arrangements",
      source: "Original fictional role-play. You need a Saturday repair workshop and can attend at 11:00. Partner script: wait for your question about Saturday, then say «Tenemos un taller a las diez.» If you explain that you need a later time or ask about eleven, say «Hay otro a las once, en la sala dos.» Wait for your confirmation and one relevant question. Answer the room question with «En la sala dos» or a materials question with «Trae un cuaderno».",
      prompt: "Use the three boxes to plan your goal, then conduct the short exchange in Spanish with a facilitator. Ask about the session, react to the offered time, ask a relevant follow-up, and confirm the usable arrangement.",
    }, "independent_practice",
      "Plan your request in the empty boxes. Exchange Spanish turns with the facilitator. Listen after each question, explain your time constraint, ask a relevant follow-up, and confirm the arrangement.",
      rubric(
        ["contingent-turn", "Use the offered information to form a relevant next turn.", "Does not communicate a session request or a response to the offer.", "Requests a session but accepts an unusable time or needs the follow-up supplied.", "Requests Saturday, communicates the time constraint, and asks a relevant follow-up after the offer."],
        ["confirmation", "Confirm the arrangement after the partner supplies new information.", "The confirmation contradicts the final time or room.", "Confirms one final detail or needs a prompt to check the other.", "Confirms eleven o'clock and room two, with comprehensible Spanish phrases."],
      ), "A supported fictional exchange elicits learner-formulated Spanish turns and uptake. Record partner prompts and repetitions."),
    select({
      id: "wl912-exchange-check", skillId: exchange, title: "Ask for clarification before agreeing",
      asset: exchangeBoard, family: "workshop-arrangements", phase: "formative_check",
      source: "Original fictional exchange. You hear «La reunión es a las seis», but the connection is unclear and you are unsure whether the hour was seis or siete. Question A: «¿Cuánto cuesta?» Question B: «¿Dónde está la biblioteca?» Question C: «¿A las seis o a las siete? ¿Puede repetir la hora?»",
      prompt: "Which turn asks for the information you need before confirming the time?",
      options: ["Question A", "Question B", "Question C"], key: 2,
      note: "Recognizes a clarification request targeted to the uncertain hour.",
    }, [
      "Identify the uncertain detail before choosing a question. You need the time clarified.",
      "The hour is unclear. Pick the question that checks the hour.",
      "Ask which question checks the uncertain hour. Scan the complete turns with equal time.",
      "Read the connection problem and all three questions. Use a large clock cue for the topic without pairing it with one answer.",
    ]),
    model({
      id: "wl912-exchange-reteach", skillId: exchange, title: "Check the agreement against the new reply",
      asset: exchangeBoard, family: "workshop-arrangements", source: workshop,
      prompt: "A learner repeats ‘A las diez’ even after asking for eleven. Revisit the partner's last reply, ‘También hay uno a las once en la sala dos.’ Model a confirmation based on that reply, ‘Entonces, a las once en la sala dos.’ Keep the latest information in the middle box while you form the last turn.",
    }, "reteach", [
      "Compare the initial offer with the partner's last reply. Use the last reply in the confirmation.",
      "First offer: ten. New agreement: eleven, room two. Confirm the new agreement.",
      "Follow the two offered times in order, then the modeled confirmation. Indicate a turn to hear again.",
      "Model the original offer and updated agreement on separate large panels. Read the final confirmation while touching only the new-information panel.",
    ]),
    select({
      id: "wl912-exchange-transfer", skillId: exchange, title: "Resolve a borrowed-equipment pickup change",
      asset: exchangeBoard, family: "equipment-pickup-exchange", phase: "transfer", difficulty: "stretch",
      source: "Original fictional exchange. You arranged to collect a camera at 17:00 at the main desk. Partner: «Hoy cerramos a las cuatro y media. Puedes recogerla a las cuatro, o mañana a las cinco.» Your role allows tomorrow at 17:00, but not today before closing. Pickup A: «Entonces voy mañana a las cinco. ¿En el mismo mostrador?» Pickup B: «Voy hoy a las cinco, gracias.» Pickup C: «¿Es una cámara azul?»",
      prompt: "Which reply uses a feasible option and checks a remaining pickup detail?",
      options: ["Pickup A", "Pickup B", "Pickup C"], key: 0,
      note: "Recognizes a relevant response and follow-up in a new transaction.",
    }, [
      "Compare the options with your role's availability. Choose a reply that confirms a feasible time and checks the place.",
      "You can go tomorrow at five. Pick the usable reply with a follow-up.",
      "Ask which reply respects closing and the role's availability while checking pickup. Read all turns in order.",
      "Read the role card and the changed hours. Scan every complete reply equally and wait for a deliberate choice.",
    ]),
    respond({
      id: "wl912-exchange-performance", skillId: exchange, title: "Arrange a volunteer introduction",
      asset: exchangeBoard, family: "workshop-arrangements",
      source: "Original fictional role-play. You want a volunteer introduction at the community garden and can arrive Sunday at noon. Partner script: after the learner asks about Sunday, offer «Podemos recibirte a las once.» If the learner says noon or asks for a later time, reply «A las doce está bien. Nos vemos en la entrada este.» After a relevant location question, repeat «En la entrada este». After a materials question, say «Trae agua».",
      prompt: "Conduct the short Spanish exchange. State the request, respond to the offered time, ask a relevant follow-up, and confirm the final arrangement. Use the empty planner for keywords if helpful.",
    }, "summative",
      "Use keywords in the empty planner. Ask about Sunday in Spanish, listen to each reply, state the time you can come, ask a relevant follow-up, and confirm the final arrangement.",
      rubric(
        ["exchange", "Formulate relevant turns after the partner's reply.", "No comprehensible request or relevant follow-up.", "Communicates the request but needs the time adjustment or follow-up provided.", "Communicates the request and noon availability and asks a relevant follow-up in comprehensible Spanish."],
        ["uptake", "Use the final time and location in a confirmation.", "Repeats the original eleven o'clock offer as the final arrangement.", "Confirms noon or the east entrance but not both.", "Confirms Sunday at noon at the east entrance using information from the replies."],
      ), "Observe an actual supported role-play. The rubric records task completion and language use rather than an official proficiency rating."),
    select({
      id: "wl912-exchange-summative", skillId: exchange, title: "Recognize a complete response to changed plans",
      asset: exchangeBoard, family: "workshop-arrangements", phase: "summative",
      source: "Original fictional exchange. Your team agreed to meet Friday at 15:00 in room one. Partner: «La sala uno no está disponible. Podemos usar la sala cuatro a las tres y media.» Your role can attend at 15:30 but needs to confirm the room. Turn A: «Nos vemos en la sala uno a las tres.» Turn B: «Puedo a las tres y media. ¿Entonces nos vemos en la sala cuatro?» Turn C: «Puedo a las tres y media. ¿Nos vemos en la sala uno?»",
      prompt: "Which response takes up the new time and checks the new room?",
      options: ["Turn A", "Turn B", "Turn C"], key: 1,
      note: "Recognizes contingent uptake. Actual learner-formulated exchange evidence comes from the separate role-play.",
      rubric: rubric(
        ["time", "Recognize a response to the newly offered hour.", "Chooses the unchanged original time.", "Recognizes a changed hour but leaves it ambiguous.", "Chooses a response with 15:30."],
        ["room", "Recognize a confirmation of the newly offered room.", "Keeps room one or gives no choice.", "Asks about a room but repeats the unavailable room.", "Chooses a response that checks room four."],
      ),
    }, [
      "Check the hour and the room against the latest partner turn. Select the response that uses both.",
      "New time and new room. Pick the response that checks both.",
      "Ask which turn uses the updated time and room. Scan all complete turns with the partner's message available.",
      "Read the old agreement, new reply, and all three turns equally. Let the learner choose before discussing why a response fits.",
    ]),

    // Grade 10, Intermediate Low interpretive reading.
    model({
      id: "wl912-simple-model", skillId: simpleText, title: "Find the change before collecting details",
      asset: gistBoard, family: "community-workshop-notice", source: radioNotice,
      prompt: "Read the whole notice. Its main purpose is to explain a temporary change to the radio workshop. In the first box write the temporary move. In the next boxes note jueves, 17:30, biblioteca and the reason, obras. The final sentence shows that the change lasts for this week, rather than establishing a permanent location.",
    }, "instruction", [
      "Read once for why the notice was sent. On a second pass, collect the day, time, place, and reason in the planner.",
      "Find what changes. Then check Thursday, the hour, the place, and how long the change lasts.",
      "Follow the planner as the reader marks the main change and supporting details. Indicate a phrase to reread.",
      "Read the entire Spanish notice on a large fixed panel. Model its main change first, then its details, without replacing the Spanish source with a translation.",
    ]),
    model({
      id: "wl912-simple-worked", skillId: simpleText, title: "Work through a temporary-change notice",
      asset: gistBoard, family: "community-workshop-notice",
      source: "Separate worked Spanish notice. «El club de dibujo se reúne este viernes a las seis y cuarto de la tarde en el museo. Esta semana cambiamos de lugar porque están pintando nuestra sala. No necesitas inscribirte otra vez. El viernes siguiente volveremos a la biblioteca.»",
      prompt: "Read all four sentences first. The main purpose is to explain a temporary move, not to cancel the club. The first sentence gives Friday at 18:15 in the museum. Porque introduces the reason, a room being painted. The last sentence returns the club to the library next Friday, so the museum is not a permanent location. Put ‘temporary move’ in the main-idea box and the time/place and return date in the detail boxes. This summary accounts for the whole notice rather than matching only museo.",
    }, "guided_practice", [
      "Follow the complete reading, then compare its opening and last sentence. Locate the reason before filling the detail boxes.",
      "Follow the change, reason, and return. Check how both ends of the notice support the main idea.",
      "Read the full notice and worked explanation with fixed source positions. Indicate a sentence or reasoning link to revisit.",
      "Read every Spanish sentence and the full worked explanation. Model the main idea and details on the blank board, keeping the return sentence visible beside the temporary-change label.",
    ]),
    select({
      id: "wl912-simple-guided", skillId: simpleText, title: "Identify the notice's main purpose",
      asset: gistBoard, family: "community-workshop-notice", phase: "guided_practice", difficulty: "intro",
      source: radioNotice + " Summary A: the center cancels the radio workshop. Summary B: the workshop changes place this week and returns next week. Summary C: the workshop moves permanently and everyone must register again.",
      prompt: "Which summary gives the notice's main message?",
      options: ["Summary A", "Summary B", "Summary C"], key: 1,
      note: "Recognizes the main idea in a short connected Spanish notice.",
    }, [
      "Read the first and last sentences together. Choose the summary that fits both.",
      "What changes this week? What happens next week? Pick the main message.",
      "Ask which summary matches the whole notice. Read each option after allowing time to review the Spanish.",
      "Read the original notice in short segments and all summaries with equal time. Ask for the main message without pairing a cue with an answer.",
    ]),
    select({
      id: "wl912-simple-practice", skillId: simpleText, title: "Combine the day, time, and place",
      asset: gistBoard, family: "community-workshop-notice", phase: "independent_practice",
      source: radioNotice + " Note A: jueves, 17:30, biblioteca. Note B: jueves, 17:00, centro juvenil. Note C: viernes, 17:30, biblioteca.",
      prompt: "Which meeting note could a participant use this week?",
      options: ["Note A", "Note B", "Note C"], key: 0,
      note: "Recognizes a usable meeting record by combining three details from the connected notice.",
    }, [
      "Check the day, start time, and place separately before choosing the complete note.",
      "This week: day, hour, place. Pick the note with all three.",
      "Ask which note matches this week's meeting. Scan each complete note in a stable order.",
      "Read the notice and then every full meeting note. Keep the three labeled planner sections empty until the learner chooses.",
    ]),
    respond({
      id: "wl912-simple-response", skillId: simpleText, title: "Explain the notice to a new participant",
      asset: gistBoard, family: "community-workshop-notice",
      source: "Original fictional Spanish notice. «El grupo de fotografía se reúne el martes a las seis de la tarde en el parque. Esta semana no usaremos la sala habitual porque la están pintando. Si llueve, nos veremos en la biblioteca a la misma hora. Trae la cámara y una bolsa para protegerla. El cambio es solo para esta semana.»",
      prompt: "Use the planner to identify the main change and two practical details. Explain in English or Spanish where the group plans to meet, what happens if it rains, and how long the change lasts. Identify a Spanish phrase that supports one detail.",
    }, "independent_practice",
      "Read the whole notice and use the blank boxes for the main change and details. Explain in English or Spanish the planned place, rainy-day alternative, and duration. Point out or read a Spanish phrase that supports your explanation.",
      rubric(
        ["meaning-and-details", "Interpret the main change and the conditional alternative.", "Does not identify either the park or the rain alternative.", "Identifies the park or library alternative but confuses a condition or time.", "Explains the park meeting and the library alternative if it rains, both at 18:00."],
        ["duration-and-evidence", "Bound the change and support a detail from the source.", "Treats the change as permanent and gives no supporting phrase.", "Notes this week or identifies relevant Spanish evidence.", "States the change applies only this week and identifies a source phrase that accurately supports a detail."],
      ), "An explanation and source reference show interpretation of Spanish input. Record the response language separately."),
    select({
      id: "wl912-simple-check", skillId: simpleText, title: "Interpret the late-arrival instruction",
      asset: gistBoard, family: "community-workshop-notice", phase: "formative_check",
      source: radioNotice + " Action A: register for the workshop again. Action B: arrive at the old center at 17:30. Action C: contact the team before 16:00 if you cannot arrive on time.",
      prompt: "Which action follows the notice's instruction for a participant who will be late?",
      options: ["Action A", "Action B", "Action C"], key: 2,
      note: "Recognizes the required action and its deadline from the conditional sentence.",
    }, [
      "Locate the sentence beginning Si no puedes. Use the complete sentence, including the deadline, to choose.",
      "You will be late. What does the notice ask you to do?",
      "Ask which action the notice gives for late arrival. Read all candidate actions without added hints.",
      "Read the unchanged conditional sentence and all actions evenly. Wait for an intentional choice before explaining the instruction.",
    ]),
    model({
      id: "wl912-simple-reteach", skillId: simpleText, title: "Use connecting words to check the summary",
      asset: gistBoard, family: "community-workshop-notice", source: radioNotice,
      prompt: "Mark porque before hay obras. That phrase gives the reason for the move. Mark la próxima semana before volveremos. It limits the duration. A summary saying ‘the workshop is canceled’ misses that it still meets at the library. A summary saying ‘the library is permanent’ ignores the return.",
    }, "reteach", [
      "Link the temporary move to its reason, then link the return to next week. Compare those two links with the incorrect summaries.",
      "Porque gives the reason. La próxima semana gives the return. Check the whole message.",
      "Follow the reason and return phrases on the planner. Indicate which link to hear again.",
      "Read the whole notice and model two connections on separate broad panels. Let the learner request a repeat of the reason or the return.",
    ]),
    select({
      id: "wl912-simple-transfer", skillId: simpleText, title: "Read a changed collection arrangement",
      asset: gistBoard, family: "community-market-collection", phase: "transfer", difficulty: "stretch",
      source: "Original fictional notice. «Los pedidos del mercado se recogen este viernes entre las cuatro y las seis de la tarde en la entrada sur. La entrada norte está cerrada por obras. No necesitas volver a pagar. Trae el número del pedido. El sábado la recogida será otra vez en la entrada norte.» Plan A: pay again and use the north entrance Friday. Plan B: bring the order number to the south entrance Friday from 16:00 to 18:00. Plan C: use the south entrance permanently at any hour.",
      prompt: "Which plan combines the Friday instructions accurately?",
      options: ["Plan A", "Plan B", "Plan C"], key: 1,
      note: "Recognizes main message and practical details in a new short Spanish notice.",
    }, [
      "Check the day and entrance first, then the time window and required item.",
      "Friday collection. Check entrance, time, and what to bring. Pick a plan.",
      "Ask which plan matches Friday's instructions. Scan the complete plans with the notice available.",
      "Read the notice and all plans with equal pacing. Let the learner revisit any Spanish sentence before selecting.",
    ]),
    select({
      id: "wl912-simple-summative", skillId: simpleText, title: "Interpret a temporary timetable change",
      asset: gistBoard, family: "community-workshop-notice", phase: "summative",
      source: "Original fictional notice. «El club de lectura se reúne este miércoles a las siete de la tarde en la sala dos. Esta semana empezamos media hora más tarde porque la sala se usa antes para otra actividad. No hay que leer un libro nuevo. Hablaremos del mismo cuento. El miércoles siguiente volveremos a las seis y media de la tarde.» Summary A: this Wednesday, 18:30 in room two with a new book. Summary B: the club cancels this week and returns at 19:00 next week. Summary C: this Wednesday, 19:00 in room two, discussing the same story, with the old time returning next Wednesday.",
      prompt: "Which summary captures the temporary change and the correct meeting details?",
      options: ["Summary A", "Summary B", "Summary C"], key: 2,
      note: "Recognizes the overall message and its supporting details. This task does not rate overall reading proficiency.",
      rubric: rubric(
        ["main-message", "Recognize the temporary shift in the meeting time.", "Selects cancellation or no interpretable answer.", "Identifies a meeting but retains the usual time for this week.", "Recognizes a later start this week and the old time returning next Wednesday."],
        ["details", "Recognize the new time, room, and unchanged reading.", "Most practical details conflict with the source.", "Some practical details match but the new hour or reading is wrong.", "Selects 19:00, room two, and the same story."],
      ),
    }, [
      "Read for what changes this week and what stays the same. Check the return sentence before choosing a summary.",
      "This week, next week, same reading. Pick the accurate summary.",
      "Ask which summary matches the temporary change and meeting details. Scan all full summaries.",
      "Read each Spanish sentence and every summary evenly. Let the learner review the whole notice before confirming.",
    ]),

    // Grade 11, Intermediate Mid interpretation with contextual vocabulary.
    model({
      id: "wl912-connected-model", skillId: connectedText, title: "Infer a procedure from connected details",
      asset: conditionBoard, family: "community-collection-policy", source: gardenNotice,
      prompt: "Read the whole message before interpreting recogida escalonada. Reserved visitors receive different fifteen-minute periods and should not arrive early. Those connected details show a collection staggered across time. The policy changes when people collect plants, while entry remains free. Put the change, each visitor condition, and its result in separate planner boxes.",
    }, "instruction", [
      "Connect the fifteen-minute periods with the instruction not to arrive early. Use those clues to infer the procedure before recording the two visitor paths.",
      "Different periods, no early arrival. That explains escalonada. Compare reserved and unreserved visitors.",
      "Follow the text clues, the inferred procedure, and the two visitor conditions. Indicate a clause to reread.",
      "Read the complete notice. Model the time periods with fixed wide bands on a board, then read the two visitor paths and the unchanged free entry.",
    ]),
    model({
      id: "wl912-connected-worked", skillId: connectedText, title: "Work through a condition before inferring access",
      asset: conditionBoard, family: "community-collection-policy",
      source: "Separate worked Spanish notice. «El taller tiene una lista de espera. Si alguien cancela antes del viernes, llamaremos a la primera persona de la lista para ofrecerle la plaza. Esa persona debe confirmar ese mismo día. Si no responde, llamaremos a la siguiente. Estar en la lista no permite entrar sin recibir y aceptar una oferta.»",
      prompt: "Infer lista de espera from the actions around it: people on the list wait for a place to become available, and an offer moves in order if someone does not respond. Connect cancellation to an offer, then connect same-day confirmation to accepting that offer. The final sentence rejects the inference that being listed already permits entry. A supported summary is ‘People wait for an offer and must accept it before attending.’ It combines the conditional sequence with the explicit access limit.",
    }, "guided_practice", [
      "Follow cancellation, offer, and confirmation as separate steps. Link the inferred phrase meaning to those actions and the final access rule.",
      "Trace who gets an offer and what confirmation changes. Revisit the final limit before summarizing.",
      "Follow each clause and its consequence on the three planner sections. Indicate a condition or inference to hear again.",
      "Read the entire notice and explanation. Model the sequence using fixed large panels, including the difference between waiting on a list and holding an accepted place.",
    ]),
    select({
      id: "wl912-connected-guided", skillId: connectedText, title: "Infer an unfamiliar phrase in context",
      asset: conditionBoard, family: "community-collection-policy", phase: "guided_practice", difficulty: "intro",
      source: gardenNotice + " Meaning A: people collect plants during assigned periods instead of all arriving together. Meaning B: people climb steps to reach the plants. Meaning C: the garden now charges different entry prices.",
      prompt: "Which meaning of recogida escalonada fits the connected details in the notice?",
      options: ["Meaning A", "Meaning B", "Meaning C"], key: 0,
      note: "Recognizes a contextual inference supported by more than one sentence.",
    }, [
      "Compare the message's instructions about periods and early arrival. Choose the meaning both details support.",
      "Use the time periods and arrival rule. Pick the meaning that fits.",
      "Ask which meaning is supported by the notice's connected details. Read all meanings without evaluating them.",
      "Read the entire notice, then each possible meaning evenly. Let the learner request any relevant clause again before choosing.",
    ]),
    select({
      id: "wl912-connected-practice", skillId: connectedText, title: "Apply the right condition to a visitor",
      asset: conditionBoard, family: "community-collection-policy", phase: "independent_practice",
      source: gardenNotice + " Visitor role: you did not reserve. Visitor plan A: collect at 10:00 because entry is free. Visitor plan B: visit after noon and choose among the plants left. Visitor plan C: ask someone to bring a reservation message you never received.",
      prompt: "Which plan fits this visitor's situation without confusing free entry with a reserved collection period?",
      options: ["Visitor plan A", "Visitor plan B", "Visitor plan C"], key: 1,
      note: "Recognizes how a condition controls the collection rule, using the whole text.",
    }, [
      "Identify which visitor group your role belongs to. Then connect its rule to what happens after noon.",
      "No reservation. Pick the plan for that visitor group.",
      "Ask which plan fits a visitor without a reservation. Read each complete plan and leave the original notice available.",
      "Use a full-size role card without a reservation marker. Read the entire notice and each candidate plan without tracing a route to an answer.",
    ]),
    respond({
      id: "wl912-connected-response", skillId: connectedText, title: "Explain why the early-arrival inference fails",
      asset: conditionBoard, family: "community-collection-policy",
      source: gardenNotice + " Reader's claim: ‘The garden is open and free, so anyone with a reservation can collect plants at ten even if their message gives eleven.’",
      prompt: "Explain in English or Spanish why the claim does or does not follow from the notice. Use two connected Spanish details as evidence. Explain what franja means here and what a reserved visitor can do if unable to attend.",
    }, "independent_practice",
      "Put the claim, the visitor condition, and the correct consequence in the empty planner. Explain in English or Spanish using two Spanish details. Include the contextual meaning of franja and the alternative for a reserved visitor who cannot come.",
      rubric(
        ["connected-evidence", "Distinguish free entry from the assigned collection period.", "Accepts the early-collection claim or gives no relevant evidence.", "Rejects the claim but explains only one relevant detail.", "Connects the assigned fifteen-minute period and no-early-arrival rule to explain why free entry does not override the reservation time."],
        ["context-and-alternative", "Infer the time term and interpret the proxy option.", "Misreads franja or the alternative.", "Explains the assigned time period or the message-carrying alternative.", "Explains franja as the assigned period and says another person may collect with the message if the reserved person cannot come."],
      ), "The learner interprets connected Spanish discourse and explains an inference with textual evidence. Record the response language."),
    select({
      id: "wl912-connected-check", skillId: connectedText, title: "Distinguish a contrast from a contradiction",
      asset: conditionBoard, family: "community-collection-policy", phase: "formative_check",
      source: gardenNotice + " Reading A: free entry cancels all collection limits. Reading B: the notice contradicts itself because some plants are reserved. Reading C: entry stays free, but plant collection follows different rules for reserved and unreserved visitors.",
      prompt: "Which reading accounts for both the free-entry statement and the collection conditions?",
      options: ["Reading A", "Reading B", "Reading C"], key: 2,
      note: "Recognizes how related statements address distinct parts of the same procedure.",
    }, [
      "Ask what the free-entry sentence concerns and what the reservation instructions concern. Choose a reading that preserves both.",
      "Check the entry sentence and the collection rules. Pick a reading supported by the whole notice.",
      "Ask which reading reconciles the two statements. Scan each full reading while leaving the notice available.",
      "Read the entry sentence and the collection clauses without adding an interpretation. Scan all three readings and wait for a selection.",
    ]),
    model({
      id: "wl912-connected-reteach", skillId: connectedText, title: "Keep an exception attached to its condition",
      asset: conditionBoard, family: "community-collection-policy", source: gardenNotice,
      prompt: "A reader applies the message-carrying option to everyone. Return to ‘Si una persona con reserva no puede venir’. That condition limits the option to a person who has a reservation but cannot attend. The following sentence explains the consequence, ‘Así no pierde su turno.’ Connect each pronoun and result back to the reserved visitor.",
    }, "reteach", [
      "Mark con reserva and no puede venir together. Link the alternative and its result back to that exact visitor.",
      "Reservation plus unable to come. That is the condition for sending someone with the message.",
      "Follow the condition, alternative, and result on the board. Indicate a connection to hear again.",
      "Model the condition with two attached labels on a large board. Read the alternative and final sentence while linking them to the same visitor label.",
    ]),
    select({
      id: "wl912-connected-transfer", skillId: connectedText, title: "Infer a phased entry procedure for a repair day",
      asset: conditionBoard, family: "repair-day-admission", phase: "transfer", difficulty: "stretch",
      source: "Original fictional notice. «El día de reparación tendrá acceso por tandas. Cada persona inscrita recibirá una hora entre las nueve y las once. Solo debe llegar a esa hora para que el equipo pueda revisar cada objeto sin prisa. Después de las once, entrarán las personas sin inscripción si queda sitio. La revisión es gratuita, pero el equipo no garantiza que pueda reparar todos los objetos. Si una persona inscrita no puede venir, debe avisar para liberar su plaza.» Interpretation A: everyone may arrive at nine because the check is free. Interpretation B: registered visitors use assigned arrival times, while unregistered visitors wait until after eleven and depend on available space. Interpretation C: free inspection guarantees every object will be repaired.",
      prompt: "Which interpretation explains acceso por tandas and keeps the notice's limits?",
      options: ["Interpretation A", "Interpretation B", "Interpretation C"], key: 1,
      note: "Recognizes a contextual phrase and its conditional consequences in a new connected Spanish text.",
    }, [
      "Use the assigned hours to infer por tandas. Then check the condition for visitors without registration and the repair limit.",
      "Check the assigned hours and entry conditions. Pick the reading that fits the whole notice.",
      "Ask which interpretation accounts for the timing and limits. Read each complete interpretation neutrally.",
      "Read the whole Spanish notice in segments, then all interpretations. Ask which connects the timing and conditions without showing a preferred path.",
    ]),
    select({
      id: "wl912-connected-summative", skillId: connectedText, title: "Interpret a collection policy with an exception",
      asset: conditionBoard, family: "community-collection-policy", phase: "summative",
      source: "Original fictional notice. «La biblioteca prepara lotes de libros para los clubes. Cada club recibirá un aviso cuando su lote esté listo. No debe acudir antes, aunque aparezcan libros disponibles en el catálogo, porque algunos ejemplares se reúnen desde otras sedes. Quien no pueda recogerlo durante los tres días siguientes al aviso debe pedir una prórroga. Sin esa petición, el lote vuelve a estar disponible para otros clubes. La prórroga amplía el plazo de recogida, pero no cambia la fecha de devolución.» Interpretation A: wait for the readiness message, request extra pickup time if needed, and keep the same return date. Interpretation B: come as soon as any book appears in the catalog, then request a later return date. Interpretation C: the readiness message reserves the books indefinitely without a request.",
      prompt: "Which interpretation connects the readiness condition, the meaning of prórroga, and its limit?",
      options: ["Interpretation A", "Interpretation B", "Interpretation C"], key: 0,
      note: "Recognizes meaning across connected sentences, including contextual vocabulary and an explicit boundary.",
      rubric: rubric(
        ["readiness", "Recognize what allows the club to collect the complete lot.", "Selects catalog availability as sufficient or gives no choice.", "Recognizes the message but treats its hold as indefinite.", "Selects waiting for the readiness message."],
        ["extension-and-limit", "Infer the extension's purpose and preserve the return-date limit.", "Treats the extension as a change to the return date or an indefinite hold.", "Recognizes extra time but omits the required request or boundary.", "Recognizes a requested pickup extension that leaves the return date unchanged."],
      ),
    }, [
      "Connect the readiness instruction to its reason. Then read what the extension changes and what it leaves fixed.",
      "Check the readiness rule and what prórroga changes. Pick the complete interpretation.",
      "Ask which interpretation preserves the readiness rule and the extension's limit. Scan every complete choice.",
      "Read all Spanish sentences and every interpretation at the same pace. Let the learner revisit any clause before confirming.",
    ]),

    // Grade 12, Intermediate Mid presentational practice.
    model({
      id: "wl912-present-model", skillId: present, title: "Connect details to a listener's purpose",
      asset: presentationBoard, family: "study-space-presentation", source: studyOptions,
      prompt: "Model a connected Spanish message. ‘Hay dos lugares para estudiar. La Biblioteca Norte está cerca de la escuela y tiene mesas silenciosas. El viaje a la Sala del Centro tarda más, pero allí se permite hablar en grupo. Los dos lugares son gratuitos. Para el proyecto de tu grupo recomiendo la Sala del Centro porque permite conversar. Cierra a las ocho, así que pueden quedarse hasta las seis y media.’ Notice how pero, porque, and así que connect details to the recommendation.",
    }, "instruction", [
      "Follow the topic, concrete details, and recommendation in the three boxes. Point out where a connector explains the choice.",
      "Topic, details, recommendation. Follow how pero, porque, and así que connect the message.",
      "Follow the full model sentence by sentence. Indicate a detail or connection you want to hear again.",
      "Read the role card and model presentation using three large fixed planner sections. Pause at the contrast and reason so the learner can revisit either.",
    ]),
    model({
      id: "wl912-present-worked", skillId: present, title: "Work through a detailed recommendation for a deadline",
      asset: presentationBoard, family: "study-space-presentation",
      source: "Separate worked planning card. A group must reach an exhibition by 18:30. Bus line two leaves at 17:30, arrives at 18:10, and costs 2 euros. Bus line five leaves at 18:00, arrives at 18:45, and costs 1 euro. The group can afford either ticket.",
      prompt: "Model a connected Spanish presentation. ‘Tenemos que llegar a la exposición antes de las seis y media de la tarde. Hay dos autobuses. La línea dos sale a las cinco y media y llega a las seis y diez. La línea dos cuesta dos euros. La línea cinco cuesta menos, pero llega a las seis y cuarenta y cinco. Los dos billetes están dentro de nuestro presupuesto. Recomiendo la línea dos porque llega a tiempo. Pagamos un euro más, pero podemos entrar antes de la hora límite.’ The opening states the listener's goal. Accurate details support the comparison, and porque links the recommendation to arrival before the deadline rather than to personal preference alone.",
    }, "guided_practice", [
      "Follow the goal, details, and recommendation. Compare both arrival times with the deadline before reviewing the reason.",
      "Listen for the purpose and concrete details. Follow why the recommended bus fits the deadline despite its higher price.",
      "Keep the two option cards and full Spanish model visible. Signal a sentence or the recommendation link to replay.",
      "Read the complete Spanish model and explanation in short portions. Use the large planner to connect the goal, both timed options, and the stated reason without requiring speech.",
    ]),
    select({
      id: "wl912-present-guided", skillId: present, title: "Choose a reason that addresses the listener",
      asset: presentationBoard, family: "study-space-presentation", phase: "guided_practice", difficulty: "intro",
      source: studyOptions + " Sentence A: «Recomiendo la Biblioteca Norte porque permite hablar en grupo.» Sentence B: «Recomiendo la Sala del Centro porque cierra a las cinco.» Sentence C: «Recomiendo la Sala del Centro porque allí pueden hablar del proyecto y quedarse hasta las seis y media.»",
      prompt: "Which recommendation uses accurate details that address the classmate's group project?",
      options: ["Sentence A", "Sentence B", "Sentence C"], key: 2,
      note: "Recognizes a listener-focused reason in a supplied Spanish presentation sentence.",
    }, [
      "Check both the fact and the listener's need. Choose a reason that supports group discussion at the available time.",
      "Classmate needs group discussion until 18:30. Pick the accurate reason.",
      "Ask which recommendation uses accurate details for this listener. Scan each full Spanish sentence equally.",
      "Read the classmate's needs and each Spanish sentence on large fixed cards. Wait for a deliberate selection without pointing to a matching detail.",
    ]),
    select({
      id: "wl912-present-practice", skillId: present, title: "Organize a detailed presentation",
      asset: presentationBoard, family: "study-space-presentation", phase: "independent_practice",
      source: studyOptions + " Outline A: list both names, give no details, and end with ‘es mejor’. Outline B: introduce the two places, compare accurate travel and use details, and connect a recommendation to group discussion and available time. Outline C: describe both places as identical and recommend the library because it closes at 20:00.",
      prompt: "Which plan would support a connected, detailed Spanish presentation for this listener?",
      options: ["Outline A", "Outline B", "Outline C"], key: 1,
      note: "Recognizes a presentation plan. Actual connected Spanish output is observed in a separate task.",
    }, [
      "Check the opening, the concrete details, and how the recommendation answers the listener's purpose.",
      "Topic, accurate details, reason for this listener. Pick the complete plan.",
      "Ask which plan gives a connected presentation grounded in the card. Read every plan in full.",
      "Use the blank planner's three tactile sections. Read every plan without filling the planner for the learner, then accept a choice.",
    ]),
    respond({
      id: "wl912-present-performance", skillId: present, title: "Present a useful recommendation in Spanish",
      asset: presentationBoard, family: "study-space-presentation", source: studyOptions,
      prompt: "Plan and deliver an eight-to-ten-sentence Spanish message for the classmate. Introduce the purpose, give at least three accurate details across the two places, and explain a recommendation that fits the listener's group and time. Use connected sentences. Rehearse once if helpful, then record the final version.",
    }, "independent_practice",
      "Use keywords in the empty planner. Give eight to ten connected Spanish sentences. Introduce the choice, include three accurate details about the two places, and explain why your recommendation fits the classmate's needs.",
      rubric(
        ["content-and-listener", "Present accurate details that support a listener-focused recommendation.", "Gives no usable recommendation or mostly inaccurate details.", "Gives a recommendation with one or two accurate details or a weak link to the listener.", "Uses at least three accurate details across both places and ties the choice to the classmate's discussion and time needs."],
        ["connected-spanish", "Sustain a comprehensible message with connected Spanish sentences.", "Isolated words do not communicate the planned message.", "Several comprehensible sentences communicate parts of the message with limited links.", "Connects topic, details, comparison, and recommendation in a comprehensible Spanish message of about eight to ten sentences."],
      ), "Observe learner-formulated connected Spanish. Record rehearsal and prompting supports. Assess communication rather than an official proficiency level."),
    select({
      id: "wl912-present-check", skillId: present, title: "Check the connector against the intended meaning",
      asset: presentationBoard, family: "study-space-presentation", phase: "formative_check",
      source: studyOptions + " The presenter wants to acknowledge a disadvantage, then explain the benefit for discussion. Version A: «El viaje a la Sala del Centro tarda más, pero allí se permite hablar en grupo.» Version B: «La Sala del Centro está más lejos, por eso la biblioteca cierra a las ocho.» Version C: «La Sala del Centro permite hablar en grupo, aunque está al lado de la escuela.»",
      prompt: "Which connected sentence preserves the facts and expresses the intended contrast?",
      options: ["Version A", "Version B", "Version C"], key: 0,
      note: "Recognizes a factually accurate connection between a drawback and a relevant benefit.",
    }, [
      "Check the two facts before deciding how the connector relates them. The intended relationship is contrast.",
      "Acknowledge a drawback and then a benefit. Pick the accurate contrast.",
      "Ask which sentence expresses the intended contrast while preserving the card's facts. Read each complete version.",
      "Read the intended relationship and each Spanish version evenly. Keep the original planning card available for review.",
    ]),
    model({
      id: "wl912-present-reteach", skillId: present, title: "Replace an unsupported preference with detail",
      asset: presentationBoard, family: "study-space-presentation", source: studyOptions,
      prompt: "The message ‘Me gusta más el centro. Es mejor’ leaves the listener without a reason. Add concrete support, ‘La Sala del Centro permite hablar en grupo. Como tu grupo necesita hablar del proyecto, recomiendo ese lugar. El viaje tarda más, pero pueden quedarse hasta las seis y media.’ The facts make the recommendation useful to this listener.",
    }, "reteach", [
      "Compare the short preference with the model. Mark an added fact and the sentence that connects it to the classmate.",
      "Add an accurate fact. Explain why that fact matters to the listener.",
      "Follow the preference, added detail, and connected reason. Indicate which part to hear again.",
      "Read both model messages on large fixed panels. Use the blank planner to show where the detail and its reason enter the second message.",
    ]),
    select({
      id: "wl912-present-transfer", skillId: present, title: "Recommend a community event to a new listener",
      asset: presentationBoard, family: "community-event-presentation", phase: "transfer", difficulty: "stretch",
      source: "Original fictional planning card. A visitor wants to hear live music outdoors on Sunday after 16:00. Jardín Sonoro has an outdoor concert Sunday at 17:00 with free entry. Cine del Barrio has an indoor film Saturday at 18:00. Message A: «Recomiendo el cine porque hay música al aire libre el domingo.» Message B: «Recomiendo el jardín, pero el concierto empieza el sábado.» Message C: «Recomiendo Jardín Sonoro. El concierto es al aire libre y empieza el domingo a las cinco. La entrada es gratuita, así que puedes escuchar música sin comprar una entrada.»",
      prompt: "Which Spanish message connects accurate event details to this visitor's purpose?",
      options: ["Message A", "Message B", "Message C"], key: 2,
      note: "Recognizes a connected presentation adapted to a different listener and purpose.",
    }, [
      "Compare the visitor's day, time, and preferred activity with the details used in each message.",
      "Check day, time, outdoor setting, and music. Pick the message that fits.",
      "Ask which message uses accurate facts for the visitor. Read every complete Spanish message.",
      "Read the visitor card and all messages evenly. Use a large blank planner to keep purpose and details available without matching them for the learner.",
    ]),
    respond({
      id: "wl912-present-assessment", skillId: present, title: "Present two project meeting options",
      asset: presentationBoard, family: "study-space-presentation",
      source: "Original fictional planning card. Your project group needs to meet Wednesday from 17:00 to 18:00. Patio del Centro has free entry, allows discussion, and closes at 18:30, but has no roof if it rains. Sala Común costs no money, allows discussion, and stays open until 19:00. It requires a reservation before noon Wednesday. Rain is possible. The group can reserve today.",
      prompt: "Plan and deliver an eight-to-ten-sentence Spanish presentation for your group. Introduce the meeting purpose, describe both options using at least three accurate details, and explain a recommendation with a drawback or condition. Use connected sentences so the group can decide what to do.",
    }, "summative",
      "Use keywords in the blank planner. Present eight to ten connected Spanish sentences about the purpose and both options. Include three accurate details and connect your recommendation to the group's time and the weather or reservation condition.",
      rubric(
        ["details-and-purpose", "Explain the options and recommend a feasible meeting place.", "Most details conflict with the planning card or no feasible recommendation is given.", "Includes some accurate details but the connection to the group's needs is incomplete.", "Uses at least three accurate details across both places and recommends a feasible choice for Wednesday 17:00–18:00."],
        ["connections-and-condition", "Use connected Spanish to explain a reason and address a trade-off.", "Isolated words do not communicate a reason or condition.", "Communicates a reason in several sentences but leaves the relevant drawback or condition unclear.", "Gives a comprehensible connected Spanish message with a reason and a clear roof/rain drawback or reservation condition."],
      ), "Observe an original Spanish presentation from a planning card. The task documents performance with supports and does not certify a proficiency rating."),
    select({
      id: "wl912-present-summative", skillId: present, title: "Recognize a detailed message for the right audience",
      asset: presentationBoard, family: "study-space-presentation", phase: "summative",
      source: "Original fictional planning card. A visitor wants a quiet place to read Saturday from 11:00 to noon. Sala Azul opens Saturday 10:00–13:00 and asks visitors to keep quiet. Plaza Abierta has live music at 11:00. Both are free. Presentation A: «Hay dos lugares gratuitos. La Sala Azul abre de diez a una el sábado y allí se pide silencio. En la plaza hay música a las once. Como quieres leer sin ruido, recomiendo la Sala Azul durante tu hora disponible.» Presentation B: «La plaza es mejor porque hay silencio durante el concierto. La sala está cerrada el sábado.» Presentation C: «La Sala Azul es silenciosa, pero abre de dos a cinco. Puedes ir a las once.»",
      prompt: "Which presentation uses connected, accurate details to explain a recommendation for this visitor?",
      options: ["Presentation A", "Presentation B", "Presentation C"], key: 0,
      note: "Recognizes a listener-focused connected presentation. Actual Spanish production is assessed separately.",
      rubric: rubric(
        ["accuracy", "Recognize details that match the source and the visitor's time.", "Selects a message with mostly contradictory details.", "Recognizes the quiet place but accepts an incompatible opening time.", "Selects the message with Saturday 10:00–13:00 and the quiet room."],
        ["listener-link", "Recognize a connected recommendation grounded in the listener's purpose.", "The message gives no relevant reason or invents quiet during music.", "The message names a relevant benefit but does not form a workable recommendation.", "The message connects quiet reading and the available hour to the recommended room."],
      ),
    }, [
      "Check the factual details, then check how the message explains its recommendation for the visitor.",
      "Quiet reading at 11:00. Pick the connected message with accurate supporting details.",
      "Ask which presentation gives an accurate recommendation for this reader. Scan every full message before accepting a signal.",
      "Read the visitor's needs and all messages with equal timing. Keep complete facts available and wait for the learner's intentional choice.",
    ]),
  ],
};

export const worldLanguages912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [exchange, simpleText, connectedText, present],
  releaseNotes: "AI-authored Spanish candidate for curriculum-owner review. Grade-specific graph objectives guide Novice High through Intermediate Mid practice in exchanges, connected-text interpretation, and detailed presentations. All scenarios and source texts are original fictional instructional material. Tasks document supported performance and do not confer an official proficiency rating.",
});
