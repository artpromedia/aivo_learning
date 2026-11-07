/**
 * Lingua Grades 3–5. Original Spanish tasks for ACTFL Novice-range
 * interpretive practice. Grade 3 locates familiar print labels and numbers,
 * Grade 4 extracts details from a short announcement, and Grade 5 combines
 * familiar words and location phrases across two sentences. The objectives
 * are AIVO graph skills and these tasks do not rate overall proficiency.
 */
import type { Activity, ContentPack, Rubric } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SCHEDULE = "aivo.world-languages.3.schedule-menu-questions";
const ANNOUNCEMENT = "aivo.world-languages.4.spoken-announcement-details";
const SCENE = "aivo.world-languages.5.draw-spoken-description";
const DATE = "2026-11-06T00:00:00Z";

function options(correctIndex: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({
    id: `choice-${index + 1}`,
    label,
    correct: index === correctIndex,
  }));
}

function access(
  source: string,
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
): Activity["adaptations"] {
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: `${supported} ${source}`,
        responseMode: "selection",
        supports: ["one question or information slot at a time", "optional replay or reread"],
      },
      LOW_VERBAL: {
        prompt: `${lowVerbal} ${source}`,
        responseMode: "selection",
        supports: ["short Spanish chunks", "pictured or printed choices for a non-speaking response"],
      },
      NON_VERBAL: {
        prompt: `${nonVerbal} ${source}`,
        responseMode: "selection",
        supports: ["stable order for partner scanning", "wait for the learner's usual confirmation"],
      },
      PRE_SYMBOLIC: {
        prompt: `Facilitator: ${preSymbolic} ${source}`,
        responseMode: "selection",
        supports: ["large tactile or high-contrast materials", "acknowledge a deliberate reach, gaze or switch confirmation"],
      },
    },
  };
}

function rubric(
  ...criteria: Array<[id: string, description: string, emerging: string, developing: string, secure: string]>
): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id,
      description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function scheduleCard(title: string, rows: ReadonlyArray<readonly [string, string, string]>): string {
  const lines = rows.map(([event, time, room], index) => {
    const y = 82 + 34 * index;
    return `<text x="27" y="${y}">${index + 1}. ${event}</text><text x="206" y="${y}">${time}</text><text x="300" y="${y}">${room}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 187"><rect width="420" height="187" fill="#f4f8fc"/><path d="M16 55h388v108H16z M187 55v108m95-108v108 M16 91h388m-388 34h388" fill="none" stroke="#577185" stroke-width="2"/><g font-family="sans-serif" font-size="15" fill="#18293c"><text x="26" y="23" font-size="19" font-weight="bold">${title}</text><text x="27" y="48">Actividad</text><text x="206" y="48">Hora</text><text x="300" y="48">Lugar</text>${lines}</g></svg>`;
}

const SCHOOL = "Horario del taller. Fila 1: Lectura, 10:00, sala A. Fila 2: Dibujo, 10:30, sala B. Fila 3: Cuentos, 11:00, sala C.";
const LIBRARY = "Horario de la biblioteca. Fila 1: Teatro, 14:00, sala 1. Fila 2: Música, 14:30, sala 2. Fila 3: Lectura, 15:00, sala 3.";
const PLANNER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 414 139"><g fill="#edf4fb" stroke="#445b71" stroke-width="2"><rect x="12" y="31" width="119" height="89" rx="7"/><rect x="148" y="31" width="119" height="89" rx="7"/><rect x="284" y="31" width="119" height="89" rx="7"/></g><g font-family="sans-serif" text-anchor="middle" fill="#15293c" font-size="16"><text x="72" y="60">Actividad</text><text x="208" y="60">Hora</text><text x="344" y="55">Lugar</text><text x="344" y="76">o material</text></g><path d="M29 99h85m51 0h85m51 0h85" stroke="#445b71" stroke-width="2"/></svg>`;
const SCENE_EXAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 366 174"><rect width="366" height="174" fill="#f6f3ea"/><path d="M86 84h191v12H86z M102 96v55m159-55v55" fill="#78533b" stroke="#473528" stroke-width="6"/><rect x="154" y="66" width="54" height="18" rx="3" fill="#b03237" stroke="#57272b" stroke-width="2"/><path d="M155 79h53" stroke="#fff" stroke-width="2"/><circle cx="119" cy="123" r="17" fill="#235f9e" stroke="#193b56" stroke-width="2"/><path d="M212 114v26m37-26v26" stroke="#563f73" stroke-width="10" stroke-linecap="round"/><path d="M207 114l5-10 5 10z M244 114l5-10 5 10z" fill="#b07d48"/><g font-family="sans-serif" text-anchor="middle" font-size="13" fill="#18293c"><text x="183" y="31">Sobre la mesa</text><text x="183" y="166">Debajo de la mesa</text></g></svg>`;
const SCENE_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 362 209"><rect width="362" height="209" fill="#f4f8fc"/><g fill="#fff" stroke="#526d85" stroke-width="2"><rect x="103" y="15" width="239" height="77"/><rect x="103" y="115" width="239" height="77"/></g><path d="M103 103h239" stroke="#694c3d" stroke-width="7"/><g font-family="sans-serif" font-size="16" fill="#18293c"><text x="13" y="60">Sobre</text><text x="13" y="160">Debajo</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-3-5-fall-2026",
  title: "World Languages · Spanish · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "3",
  skillGraphRefs: ["k12w2-world-languages-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Use Spanish print and short read-alouds to find details, complete a plan and reconstruct a scene.",
      supports: ["Spanish notices with labeled columns", "transcripts available as an access option"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Use a model, then inspect one row, planning slot or scene feature at a time while the full Spanish source remains available.",
      supports: ["step-by-step locator cues", "optional replay of the whole source or one segment"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Find a printed word or listen to a short phrase, then answer through a printed or pictured choice.",
      supports: ["short replayable phrases", "visual or tactile option cues"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Follow the source and respond through touch, gaze or a switch while choices remain in a stable order.",
      supports: ["partner-assisted scanning", "unhurried confirmation"],
      responseModes: ["selection"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator presents real objects or large tactile models and reads the same Spanish cues. Record which detail the learner identifies and the support used.",
      supports: ["large tactile rows and real classroom objects", "facilitator models with hands-off wait time"],
      responseModes: ["selection"],
    },
  },
  assets: [
    {
      id: "taller-horario", kind: "inline_svg",
      src: scheduleCard("Horario del taller", [["Lectura", "10:00", "sala A"], ["Dibujo", "10:30", "sala B"], ["Cuentos", "11:00", "sala C"]]),
      alt: SCHOOL,
    },
    {
      id: "biblioteca-horario", kind: "inline_svg",
      src: scheduleCard("Horario de la biblioteca", [["Teatro", "14:00", "sala 1"], ["Música", "14:30", "sala 2"], ["Lectura", "15:00", "sala 3"]]),
      alt: LIBRARY,
    },
    {
      id: "blank-announcement-plan", kind: "inline_svg", src: PLANNER,
      alt: "Three blank spaces labeled Actividad (activity), Hora (time), and Lugar o material (place or material).",
    },
    {
      id: "example-table-scene", kind: "inline_svg", src: SCENE_EXAMPLE,
      alt: "A red book on the table, with a blue ball and two pencils underneath it.",
    },
    {
      id: "blank-table-scene", kind: "inline_svg", src: SCENE_BOARD,
      alt: "Two empty spaces separated by a tabletop line. Sobre labels the top space, and Debajo labels the bottom space.",
    },
  ],
  activities: [
    // Grade 3: use the event label to locate a row, then follow the needed column.
    {
      id: "wl35-schedule-instruction", title: "Follow a row to the right column",
      skillId: SCHEDULE, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["taller-horario"],
      prompt: `${SCHOOL} ¿A qué hora es Dibujo? Find Dibujo in Actividad. Trace along row 2 to Hora: 10:30. The same row gives a different answer under Lugar: sala B. Keep a finger or marker on the row when you change columns.`,
      adaptations: access(SCHOOL,
        "Find Dibujo first. Hold row 2 with a marker. Move from the event to Hora, then to Lugar, to compare the two answers.",
        "Dibujo: row 2. Hora: 10:30. Lugar: sala B. Point along that path as each word is read.",
        "A partner traces the Dibujo row and pauses at both cells. Signal which cell says when the activity starts.",
        "Offer a large three-row schedule with raised lines. Read Dibujo, then trace to 10:30 and sala B without moving the learner's hand. Revisit either cell at their signal."),
    },
    {
      id: "wl35-schedule-guided", title: "Find a room without reading the wrong row",
      skillId: SCHEDULE, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["taller-horario"],
      prompt: `${SCHOOL} ¿Dónde es Lectura? Trace from Lectura to the Lugar column and choose the room, then point to the row that helped.`,
      choices: options(1, "Sala B, fila 2", "Sala A, fila 1", "Sala C, fila 3"),
      adaptations: access(SCHOOL,
        "Look for Lectura under Actividad. Read across only that row to Lugar. Choose its room and row.",
        "Busca Lectura. ¿Dónde? Choose the room and row.",
        "Scan the three event cells. When you find Lectura, follow that row to Lugar and select the room-and-row pair.",
        "Ask ¿Dónde es Lectura? Read each event by touching its large raised row label. At the learner's signal, trace the chosen row to its room. Offer the three room-and-row options in screen order."),
    },
    {
      id: "wl35-schedule-independent-room", title: "Find the music room",
      skillId: SCHEDULE, type: "tap", phase: "independent_practice", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["biblioteca-horario"],
      prompt: `${LIBRARY} ¿Dónde es Música? Select the room and the row where you found it.`,
      choices: options(2, "Sala 3, fila 3", "Sala 1, fila 1", "Sala 2, fila 2"),
      adaptations: access(LIBRARY,
        "Keep the event and room headings in view. Find Música, then choose its room and row.",
        "Música. ¿Dónde? Choose the room and row.",
        "Find Música using a cover strip or partner scan. Keep that row visible while you signal the matching room-and-row option.",
        "Offer three full-width row cards. Read each with the same intonation. Pause for the learner to locate Música, then scan the room-and-row options without marking an answer."),
    },
    {
      id: "wl35-schedule-independent-time", title: "Check when rehearsal starts",
      skillId: SCHEDULE, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      prompt: "Ensayos de hoy. Fila 1: Baile, 9:15. Fila 2: Teatro, 9:45. Fila 3: Coro, 10:15. ¿A qué hora es el ensayo de Teatro? Choose the start time and its row.",
      choices: options(0, "9:45, fila 2", "10:15, fila 3", "9:15, fila 1"),
      adaptations: access("Ensayos de hoy. Fila 1: Baile, 9:15. Fila 2: Teatro, 9:45. Fila 3: Coro, 10:15.",
        "Find Teatro. Answer the time question using the matching line, then choose the time-and-row pair.",
        "Teatro. ¿A qué hora? Choose the time and row.",
        "Scan the three schedule strips for Teatro. Use your signal to choose when its rehearsal starts and which row shows it.",
        "Lay the three rehearsal entries on separate high-contrast strips. Read the heading and each strip. Ask ¿A qué hora es el ensayo de Teatro? Let the learner request a reread before scanning the time-and-row options."),
    },
    {
      id: "wl35-schedule-formative", title: "Tell a time answer from a place answer",
      skillId: SCHEDULE, type: "match", phase: "formative_check", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["biblioteca-horario"],
      prompt: `${LIBRARY} A partner asks ¿A qué hora es Teatro? Match the question to an answer that gives the time from the correct row.`,
      choices: options(2, "Sala 1, fila 1", "14:30, fila 2", "14:00, fila 1"),
      adaptations: access(LIBRARY,
        "Decide whether ¿A qué hora? asks for a time or a room. Use the Teatro row to choose.",
        "Teatro. ¿A qué hora? Match the time, not the room.",
        "Find Teatro in the row scan. Choose the card in which the answer comes from Hora, using your usual signal.",
        "Read ¿A qué hora es Teatro? while the learner can explore the clock heading token and room heading token. Scan all three answers without emphasizing the correct one."),
    },
    {
      id: "wl35-schedule-reteach", title: "Cover the other rows",
      skillId: SCHEDULE, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["biblioteca-horario"],
      prompt: `${LIBRARY} If you found Música instead of Lectura, reread the event labels. Hold only the Lectura row in view. Where is it? The Lugar column says sala 3. Slide to Hora without changing rows: 15:00.`,
      adaptations: access(LIBRARY,
        "Use a strip to show only row 3. Compare the two answers in that row: Lugar is sala 3 and Hora is 15:00.",
        "Find Lectura. Stay on row 3. Sala 3 tells where. 15:00 tells when.",
        "Follow along the isolated Lectura row. Signal whether the partner should reread the room cell or the time cell.",
        "Model placing a straight edge under the Lectura row, then read across. Let the learner touch or attend to each raised cell. Pause to let them choose a cell to revisit."),
    },
    {
      id: "wl35-schedule-transfer", title: "Use a different notice at a museum",
      skillId: SCHEDULE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:travel_directions_and_places"],
      prompt: "Visitas del museo (lugar | hora | visita). Fila 1: Entrada norte | 11:20 | Dinosaurios. Fila 2: Patio | 11:40 | Plantas. Fila 3: Entrada sur | 12:00 | Rocas. ¿Dónde y a qué hora es la visita de Plantas? Choose a meeting note and locate its row. The event is in the last column this time.",
      choices: options(1, "Entrada norte, 11:20, fila 1", "Patio, 11:40, fila 2", "Entrada sur, 12:00, fila 3"),
      evidenceClaim: { demand: "recognition", note: "Recognizes a meeting note from a new notice with a changed column order." },
      adaptations: access("Visitas del museo (lugar | hora | visita). Fila 1: Entrada norte | 11:20 | Dinosaurios. Fila 2: Patio | 11:40 | Plantas. Fila 3: Entrada sur | 12:00 | Rocas.",
        "Find Plantas in the last column. Move left on the same row to find its meeting place and time.",
        "Plantas. ¿Dónde? ¿A qué hora? Choose the meeting note and row.",
        "Scan the last cells to locate Plantas, then scan the two cells before it. Choose a note matching those cells.",
        "Present all three rows left-to-right as printed: place, time, visit. Ask ¿Dónde y a qué hora es la visita de Plantas? Read each row in order and wait for the learner to choose a meeting note by their usual signal."),
    },
    {
      id: "wl35-schedule-summative", title: "Answer two questions from a club schedule",
      skillId: SCHEDULE, type: "multiple_choice", phase: "summative", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      prompt: "Clubes de hoy. Fila 1: Ajedrez, 14:20, sala 4. Fila 2: Arte, 14:40, sala 2. Fila 3: Robótica, 15:00, sala 7. ¿A qué hora es Ajedrez? ¿Dónde es Robótica? Select the note that answers both questions. Use the included row numbers to locate and mark your evidence.",
      choices: options(2,
        "14:40 fila 2; sala 7 fila 3",
        "15:00 fila 3; sala 2 fila 2",
        "14:20 fila 1; sala 7 fila 3",
      ),
      rubric: rubric(
        ["answers", "Identifies the start time for Ajedrez and room for Robótica.", "Neither detail matches its event.", "One detail matches its event and column.", "The time is 14:20 and the room is sala 7."],
        ["source", "Locates the schedule entries used.", "Cannot locate either event row yet.", "Locates one relevant row.", "Marks or directs marking of row 1 for Ajedrez and row 3 for Robótica."],
      ),
      evidenceClaim: { demand: "recognition", note: "Selects a pair of details and identifies its source rows; no independent Spanish production is claimed." },
      adaptations: access("Clubes de hoy. Fila 1: Ajedrez, 14:20, sala 4. Fila 2: Arte, 14:40, sala 2. Fila 3: Robótica, 15:00, sala 7.",
        "Find Ajedrez and answer ¿A qué hora? Then find Robótica and answer ¿Dónde? Choose one note and mark both source rows.",
        "Ajedrez: ¿a qué hora? Robótica: ¿dónde? Pick both details and show their rows.",
        "Scan the schedule once for the time of Ajedrez and again for the room of Robótica. Signal the note, then indicate each source row.",
        "Read the unchanged schedule. Ask ¿A qué hora es Ajedrez? and then ¿Dónde es Robótica? Offer the full notes in screen order and record the chosen note and the rows the learner directs you to mark."),
    },
    // Grade 4: listen for what, when, and one detail that affects the plan.
    {
      id: "wl35-announcement-instruction", title: "Listen for three details that help you plan",
      skillId: ANNOUNCEMENT, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-announcement-plan"],
      prompt: "Hear this Spanish announcement read aloud: «Atención. El taller de dibujo empieza a las dos y diez de la tarde en la sala seis.» Put taller de dibujo in Actividad, 14:10 in Hora and sala 6 in Lugar. Empieza points you to when it starts. En la sala tells you where. Replay the whole notice, then check each field.",
      adaptations: access("«Atención. El taller de dibujo empieza a las dos y diez de la tarde en la sala seis.»",
        "Listen once for the event. On a replay, pause after empieza and after en la sala. Model entering taller de dibujo, 14:10, sala 6.",
        "Listen: taller de dibujo, dos y diez de la tarde, sala seis. Point to the activity, time and place slots in that order.",
        "A partner reads the whole notice and then offers the activity, clock and room cues. Signal which cue belongs in each slot while hearing the notice again.",
        "Read the Spanish notice at a natural pace. Model putting a thick drawing pad, a clock card marked 14:10, and a room tag marked 6 into three large slots. Pause for the learner to request or indicate each detail."),
    },
    {
      id: "wl35-announcement-guided", title: "Listen again for what to bring",
      skillId: ANNOUNCEMENT, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-announcement-plan"],
      prompt: "Have this school notice read or replayed: «La práctica de teatro empieza a las tres de la tarde. Traigan un cuaderno.» Fill the three plan slots. The last slot asks for a material this time. Listen for Traigan and choose the plan that fits.",
      choices: options(0, "Teatro · 15:00 · cuaderno", "Dibujo · 15:00 · papel", "Teatro · 14:00 · lápiz"),
      adaptations: access("«La práctica de teatro empieza a las tres de la tarde. Traigan un cuaderno.»",
        "Listen for the activity, then the time. Replay the last sentence and fill the materials slot before choosing the plan.",
        "What starts? What time? What to bring? Listen again, then choose the plan.",
        "Partner scan: let the learner hear the notice, then offer each plan in the same activity, time and material order. Confirm the chosen plan.",
        "Read both Spanish sentences. Give access to large theater and drawing markers, clock cards, and safe one-piece classroom objects or models. Scan the three plans in their displayed order and wait for an intentional choice."),
    },
    {
      id: "wl35-announcement-independent-place", title: "Pick a plan for the science club",
      skillId: ANNOUNCEMENT, type: "tap", phase: "independent_practice", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-announcement-plan"],
      prompt: "Listen to the school message, with replay if needed: «El club de ciencias empieza a las cuatro y cuarto de la tarde en el patio.» Choose a plan that records the event, time and place.",
      choices: options(1, "Ciencias · 16:00 · patio", "Ciencias · 16:15 · patio", "Música · 16:15 · sala 3"),
      adaptations: access("«El club de ciencias empieza a las cuatro y cuarto de la tarde en el patio.»",
        "Hear the complete message before choosing. On request, replay the message while you check the three plan slots.",
        "Listen. Club, time, place. Pick the matching plan.",
        "Listen or use the printed source. Scan the options one complete plan at a time. Confirm a plan with your usual signal.",
        "Read the whole notice and repeat on request. Offer the three plan strips, with time and place represented by clock and location cues. Keep all source details and do not narrow the options for the learner."),
    },
    {
      id: "wl35-announcement-formative", title: "Which clock matches the notice?",
      skillId: ANNOUNCEMENT, type: "match", phase: "formative_check", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-announcement-plan"],
      prompt: "Listen: «El ensayo del coro empieza a las dos y media de la tarde. Traigan la carpeta azul.» A partner has entered Coro and carpeta azul. Which time belongs in the middle slot?",
      choices: options(2, "14:00", "15:30", "14:30"),
      adaptations: access("«El ensayo del coro empieza a las dos y media de la tarde. Traigan la carpeta azul.»",
        "The event and material are entered. Listen again for what follows empieza, then choose the time.",
        "Coro. Which time? Listen for dos y media and match the clock.",
        "The partner reads the unchanged notice. Scan the clock cards and signal the time that belongs in Hora.",
        "Offer large clock cards corresponding to 14:00, 15:30 and 14:30 in order. Read the notice, including the choir and folder details. Allow a replay, then record the intentional clock choice."),
    },
    {
      id: "wl35-announcement-reteach", title: "Check the meaning of cuarto and media",
      skillId: ANNOUNCEMENT, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-announcement-plan"],
      prompt: "Read both examples aloud: «El coro empieza a las dos y cuarto de la tarde» and «El coro empieza a las dos y media de la tarde.» The event stays the same. Y cuarto adds 15 minutes, so 14:15 fits the first notice. Y media adds 30 minutes, so 14:30 fits the second. Listen again and compare the two clock times.",
      adaptations: access("«El coro empieza a las dos y cuarto de la tarde.» «El coro empieza a las dos y media de la tarde.»",
        "Hear both notices. The choir stays the same. Pair y cuarto with 14:15 and y media with 14:30, then play the pair again.",
        "Coro both times. Cuarto: 14:15. Media: 14:30. Point to the two time cards as they are modeled.",
        "Hear each full notice while the partner presents the corresponding clock card. Signal which card you want to compare again.",
        "Model a quarter turn and a half turn on a large teaching clock. Say each whole notice and move the minute hand as you say y cuarto or y media. Follow the learner's signal to revisit either modeled time."),
    },
    {
      id: "wl35-announcement-transfer", title: "Make a plan from a park notice",
      skillId: ANNOUNCEMENT, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:community_events_and_celebrations"],
      prompt: "At a neighborhood park, listen to this volunteer announcement: «La limpieza del parque empieza a las once de la mañana. Nos vemos junto a la fuente.» Choose a note a friend can use to join the correct activity at the correct time and place.",
      choices: options(1, "Concierto · 11:00 · fuente", "Limpieza · 11:00 · fuente", "Limpieza · 12:00 · puerta"),
      evidenceClaim: { demand: "recognition", note: "Selects a usable note from a new community notice with an unfamiliar meeting phrase." },
      adaptations: access("«La limpieza del parque empieza a las once de la mañana. Nos vemos junto a la fuente.»",
        "The announcement uses Nos vemos to tell where to meet. Hear the whole message and pick a note with all three details.",
        "Activity, time, meeting place. Listen to the park notice and pick one note.",
        "Ask for a replay when needed. Scan each activity, time and place card together; select one complete note.",
        "Read both sentences. Set out large meeting-place models for a fountain and a gate, plus activity and clock cues. Scan complete notes in their listed order and wait for confirmation."),
    },
    {
      id: "wl35-announcement-summative", title: "Record a message for a classmate",
      skillId: ANNOUNCEMENT, type: "multiple_choice", phase: "summative", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      prompt: "Listen and replay as needed: «El taller de música empieza a las tres y media de la tarde en la sala ocho.» Choose the complete note that gives a classmate the event, the start time and the room. In the notes, s. means sala. If you used the printed source, record that access choice.",
      choices: options(2, "Música 15:00, s.8", "Música 15:30, s.6", "Música 15:30, s.8", "Arte 15:30, s.8"),
      rubric: rubric(
        ["event", "Records the announced event.", "Selects Arte or gives no event after access is confirmed.", "Recognizes a workshop without identifying which one.", "Records the music workshop."],
        ["logistics", "Records the announced start time and room.", "Neither the start time nor the room matches.", "Records either 15:30 or sala 8 accurately.", "Records both 15:30 and sala 8."],
      ),
      evidenceClaim: { demand: "recognition", note: "A spoken presentation supports listening evidence; use of print is recorded as a reading-access pathway." },
      adaptations: access("«El taller de música empieza a las tres y media de la tarde en la sala ocho.»",
        "Listen for the event. Replay to check the time and room, then choose one note. Read s. as sala. Record if you used print.",
        "Listen: event, time, room. S. means sala. Pick one note. Show if you used print.",
        "Listen or read the same notice. Scan all four notes in fixed order. Read s. as sala. Indicate the note and the access method separately.",
        "Read the original Spanish notice and repeat on request. Scan all four notes with the same timing and voice, reading s. as sala. Use large activity, clock and room cues. Record the learner's confirmation and the input supports used."),
    },
    // Grade 5: retain and combine objects, attributes and locations from a description.
    {
      id: "wl35-scene-instruction", title: "Build a picture one Spanish clue at a time",
      skillId: SCENE, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["example-table-scene"],
      prompt: "Listen to this Spanish description: «Sobre la mesa hay un libro rojo. Debajo de la mesa hay una pelota azul y dos lápices.» Find the red book, the blue ball and the two pencils in the model. Sobre places the book on the table. Debajo places the ball and both pencils under it. Rehear the description and trace each part.",
      adaptations: access("«Sobre la mesa hay un libro rojo. Debajo de la mesa hay una pelota azul y dos lápices.»",
        "Listen for a thing, then its color or count. Replay to check the position. Trace the book on the table and the ball and two pencils underneath.",
        "Libro rojo, sobre. Pelota azul y dos lápices, debajo. Point to each part of the model during the reread.",
        "Follow the partner as they scan the two areas in the model. Request another reading to check the book, ball and pencil group separately.",
        "Model the whole description on a stable tabletop using a large red book, a large blue ball and two long, blunt one-piece pencil models. Read the whole description and revisit a location at the learner's signal."),
    },
    {
      id: "wl35-scene-guided", title: "Listen for the number and the position",
      skillId: SCENE, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen and picture this: «Sobre la mesa hay dos libros verdes. Debajo de la mesa hay una mochila roja.» Check how many books, what color they are and where the bag is. Choose the scene record that fits.",
      choices: options(0, "2 green books on; red bag under", "1 green book on; red bag under", "Red bag on; 2 green books under"),
      adaptations: access("«Sobre la mesa hay dos libros verdes. Debajo de la mesa hay una mochila roja.»",
        "Listen for dos libros verdes in the first sentence. Replay the second to place the bag before choosing a whole scene.",
        "How many books? Which color? Where is the bag? Listen and pick a scene record.",
        "Scan the tabletop and lower area. Follow the Spanish cue, then indicate a candidate arrangement without speaking.",
        "Prepare the three complete arrangements with large book and bag models before reading both sentences. Present each arrangement in screen order without highlighting a count or position. Let the learner examine and select one."),
    },
    {
      id: "wl35-scene-independent", title: "Follow the two sentences, not the first object alone",
      skillId: SCENE, type: "tap", phase: "independent_practice", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen and replay if needed: «Debajo de la mesa hay dos cajas amarillas. Sobre la mesa hay un cuaderno verde.» Choose the scene that fits both sentences, including the number and colors.",
      choices: options(2, "2 yellow boxes on; green notebook under", "3 yellow boxes under; green notebook on", "2 yellow boxes under; green notebook on"),
      adaptations: access("«Debajo de la mesa hay dos cajas amarillas. Sobre la mesa hay un cuaderno verde.»",
        "Listen for the area mentioned first, then check the second area. Use both sentences when choosing a scene.",
        "Listen: boxes and notebook. Count the boxes and locate both groups before choosing.",
        "Scan one candidate arrangement at a time. Replay both sentences when needed, then signal the arrangement you want to submit.",
        "Use large box models and a green notebook on a stable raised tabletop board. Read the description in the stated order. Present the three complete models at the same pace, then record an intentional confirmation."),
    },
    {
      id: "wl35-scene-draw", title: "Sketch a new scene from the description",
      skillId: SCENE, type: "draw", phase: "independent_practice", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen and replay if needed: «Sobre la mesa hay una caja roja. Debajo de la mesa hay dos cuadernos verdes.» Draw the scene or label simple shapes with their colors. Include the box, both notebooks and their positions.",
      rubric: rubric(
        ["details", "Represents the objects, their quantities and colors.", "The objects are missing or do not match the description.", "Represents some objects accurately but omits a color or the second notebook.", "Shows one red box and two green notebooks."],
        ["positions", "Shows where the two groups belong.", "The positions are omitted or reversed.", "One group is placed in the stated area.", "Places the box on the table and both notebooks under it."],
      ),
      evidenceClaim: { demand: "reconstruction", note: "Sketches or labels a model from the same Spanish description." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Use the two blank zones to keep the groups apart. Listen and replay: «Sobre la mesa hay una caja roja. Debajo de la mesa hay dos cuadernos verdes.» Make a simple mark for each object. Add its color or a color label and check its position.",
            responseMode: "drawing",
            supports: ["blank zones without target objects", "repeat each sentence in Spanish without supplying the answer"],
          },
        },
      },
    },
    {
      id: "wl35-scene-formative", title: "Notice the missing clue",
      skillId: SCENE, type: "match", phase: "formative_check", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen: «Sobre la mesa hay una taza azul. Debajo de la mesa hay dos libros rojos.» A classmate places one blue cup on the table and one red book underneath. What single change would complete the scene?",
      choices: options(1, "Move the blue cup underneath", "Add one red book underneath", "Change the red book to blue"),
      adaptations: access("«Sobre la mesa hay una taza azul. Debajo de la mesa hay dos libros rojos.»",
        "Compare the cup, the book color and the book count with the model: one blue cup on the table and one red book below. Match the missing change.",
        "The model has a blue cup on top and one red book below. Listen, then match the needed change.",
        "Review the model with one blue cup above and one red book below. Scan the three possible changes and signal which would make it match.",
        "Set out one large blue cup on the table and one large red book underneath. Read the whole description. Offer the three changes in screen order and allow a replay before the learner signals."),
    },
    {
      id: "wl35-scene-reteach", title: "Separate where from how many",
      skillId: SCENE, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen to «Sobre la mesa hay dos vasos azules. Debajo de la mesa hay un libro amarillo.» Make two checks. Sobre and debajo tell you where to put each group. Dos and un tell you how many belong in that group. Model two blue cups on the table and one yellow book under it, then replay to check color.",
      adaptations: access("«Sobre la mesa hay dos vasos azules. Debajo de la mesa hay un libro amarillo.»",
        "Use the two blank zones. First model which group goes where. On a second reading, add the number and color for each group.",
        "Sobre: two blue cups. Debajo: one yellow book. Match a location cue to each modeled group.",
        "Follow as the partner puts both blue cups above and one yellow book below. Indicate which zone to check again as you hear the same description.",
        "Build the modeled scene with two large blue cups and one yellow book. Read each Spanish clause as you place its group. Pause for a signal to replay the number or location cue."),
    },
    {
      id: "wl35-scene-transfer", title: "Rebuild a scene for a market stall",
      skillId: SCENE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:shopping_and_markets"],
      assetRefs: ["blank-table-scene"],
      prompt: "At a market stall, listen to this setup note: «Debajo de la mesa hay una cesta verde. Sobre la mesa hay tres naranjas.» Choose the layout a new helper could use to set up the stall correctly.",
      choices: options(0, "Green basket under; 3 oranges on", "3 oranges under; green basket on", "Red basket under; 3 oranges on"),
      evidenceClaim: { demand: "recognition", note: "Selects a layout for a new Spanish utterance in a market setting." },
      adaptations: access("«Debajo de la mesa hay una cesta verde. Sobre la mesa hay tres naranjas.»",
        "Listen once for what goes below, then again for what goes on top. Choose a layout that also gets the color and count right.",
        "Basket and oranges. Listen for color, number and where. Choose a layout.",
        "Scan the complete stall layouts. Ask to hear the first or second sentence again before confirming a layout.",
        "Offer large basket models and three large orange replicas. Read the setup note as given. Present the full alternatives at an even pace and let the learner confirm a layout."),
    },
    {
      id: "wl35-scene-summative", title: "Choose the scene a classmate described",
      skillId: SCENE, type: "multiple_choice", phase: "summative", difficulty: "core",
      tags: ["context:school_and_classroom_exchanges"],
      assetRefs: ["blank-table-scene"],
      prompt: "Listen to the whole description and replay if needed: «Debajo de la mesa hay un bolso morado. Sobre la mesa hay tres libros azules.» Choose the scene that matches the objects, count, colors and positions. If you used the printed source, record that access choice.",
      choices: options(1, "3 blue books under; purple bag on", "Purple bag under; 3 blue books on", "2 blue books on; purple bag under"),
      rubric: rubric(
        ["details", "The selected scene matches the objects, number and colors.", "Neither group has the stated combination of object and attributes.", "One group has the stated color and number, or the objects are right with an attribute wrong.", "Shows one purple bag and three blue books."],
        ["positions", "The selected scene places both groups as described.", "Neither group is in its stated location.", "One group is in its stated location.", "Places the bag under the table and the books on it."],
      ),
      evidenceClaim: { demand: "recognition", note: "Selects a scene with at least three stated details. Listening evidence depends on the actual input used." },
      adaptations: access("«Debajo de la mesa hay un bolso morado. Sobre la mesa hay tres libros azules.»",
        "Check each area by listening once more, then select a whole scene. Record whether the printed description was used.",
        "Bag and books. Count, color and place. Choose one scene and show if you used print.",
        "Listen or use the printed source. Scan the three complete scenes with the partner, then indicate a scene and the input used.",
        "Prepare the three arrangements with a large purple bag and large blue book models. Read the Spanish description. Present all three complete arrangements without cueing and record the learner's intentional confirmation and input supports."),
    },
  ],
};

export const worldLanguages35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [SCHEDULE, ANNOUNCEMENT, SCENE],
  releaseNotes: "Candidate for curriculum owner review. Three original Spanish interpretive lessons: use a schedule, follow an announcement, and reconstruct a described scene. ACTFL Novice-range interpretive practice does not rate overall proficiency.",
});
