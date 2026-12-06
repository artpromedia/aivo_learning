import { buildIntervention, observe, type Routine } from "./build.js";

export type WordPosition = "initial" | "medial" | "final";
export type ArticulationLocale = "en-US" | "es";
interface SoundSet {
  phoneme: string;
  words: Record<WordPosition, readonly [string, string, string]>;
}

const sets = {
  "en-US": [
    { phoneme: "/m/", words: { initial: ["map", "mask", "mug"], medial: ["lemon", "timer", "summer"], final: ["team", "room", "time"] } },
    { phoneme: "/n/", words: { initial: ["note", "name", "net"], medial: ["dinner", "tennis", "panel"], final: ["pen", "fan", "train"] } },
    { phoneme: "/l/", words: { initial: ["lamp", "line", "list"], medial: ["salad", "pilot", "color"], final: ["bell", "tool", "mail"] } },
    { phoneme: "/s/", words: { initial: ["seat", "safe", "sand"], medial: ["messy", "lesson", "racing"], final: ["bus", "class", "case"] } },
  ],
  es: [
    { phoneme: "/s/", words: { initial: ["sol", "sopa", "sello"], medial: ["mesa", "paseo", "casa"], final: ["dos", "mes", "tres"] } },
    { phoneme: "/n/", words: { initial: ["nube", "nota", "nido"], medial: ["lana", "mano", "cena"], final: ["pan", "tren", "jardín"] } },
    { phoneme: "/l/", words: { initial: ["luna", "lupa", "lata"], medial: ["pala", "sala", "fila"], final: ["sal", "papel", "nivel"] } },
    { phoneme: "/d/", words: { initial: ["dado", "duda", "ducha"], medial: ["cadena", "rueda", "nido"], final: ["red", "pared", "ciudad"] } },
  ],
} as const satisfies Record<ArticulationLocale, readonly SoundSet[]>;

/** Reuse the selected speaker's dialect and honor pass/stop. These exemplars
 * support optional practice and observation. They are never a diagnostic list
 * or a reference for automated pronunciation grading. */
export const ARTICULATION_PRACTICE_SETS = sets;

/** Word-final realizations may differ across Spanish dialects. Record them as observed. */
export const SPANISH_ARTICULATION_OBSERVATION_NOTES = {
  "/s/": "La /s/ final puede pronunciarse, aspirarse u omitirse, según la variedad y el contexto.",
  "/d/": "La /d/ entre vocales y en posición final puede debilitarse u omitirse según la variedad y el contexto.",
  "/n/": "La /n/ final puede realizarse en distintos puntos de articulación, según la variedad y el contexto.",
  "/l/": "Registra la pronunciación de la variedad del hablante sin penalizar las realizaciones locales.",
} as const;

function articulationRoutines(locale: ArticulationLocale): Routine[] {
  if (locale === "es") {
    return sets.es.map(({ phoneme, words }, index) => ({
      id: `sound-${index + 1}`,
      title: `Practicar el sonido ${phoneme} en distintas posiciones`,
      objective: `Observar la práctica voluntaria de ${phoneme} al principio, en medio y al final de la palabra, según la variedad del hablante.`,
      model: `Una persona que habla tu variedad dice estas palabras a un ritmo cómodo: ${words.initial[0]}, ${words.medial[0]} y ${words.final[0]}. Puedes escuchar, practicar o pasar.`,
      visual: `Inicio: ${words.initial[0]} | Medio: ${words.medial[0]} | Final: ${words.final[0]}`,
      guided: observe(`¿Cuál quieres escuchar o practicar para el sonido ${phoneme}? También puedes pasar.`, words.initial[0], words.medial[0], words.final[0], "Pasar"),
      independent: observe(`Escoge una palabra para escuchar o practicar: ${words.initial[1]}, ${words.medial[1]} o ${words.final[1]}. También puedes pasar.`, words.initial[1], words.medial[1], words.final[1], "Pasar"),
      check: observe(`Elige qué prefieres hacer con ${words.final[1]} al final o ${words.medial[1]} en medio.`, `Escuchar ${words.final[1]}`, `Practicar ${words.medial[1]}`, "Pasar"),
      reteach: `Si lo pides, tu acompañante dice ${words.medial[2]} una vez más a un ritmo cómodo y con su pronunciación habitual.`,
      transfer: observe(`Elige otra palabra: ${words.initial[2]}, ${words.medial[2]} o ${words.final[2]}. Si quieres, escúchala o pruébala en una frase corta.`),
      assess: {
        ...observe(`Para el sonido ${phoneme}, puedes escuchar, practicar, cambiar de ejemplo o pasar. El adulto anota tu elección sin calificar tu pronunciación.`),
        facilitatorScript: SPANISH_ARTICULATION_OBSERVATION_NOTES[phoneme],
      },
    }));
  }

  return sets[locale].map(({ phoneme, words }, index) => ({
    id: `sound-${index + 1}`,
    title: `Practise ${phoneme} in word positions`,
    objective: `Observe optional practice of ${phoneme} at the start, middle and end of a word in the speaker's dialect.`,
    model: `A fluent speaker models the sound in these words at a comfortable pace: ${words.initial[0]}, ${words.medial[0]}, ${words.final[0]}. Listen, join in or pass.`,
    visual: `Start: ${words.initial[0]} | Middle: ${words.medial[0]} | End: ${words.final[0]}`,
    guided: observe(`Which word would you like to hear or practise for ${phoneme}? You can pass.`, words.initial[0], words.medial[0], words.final[0], "Pass"),
    independent: observe(`Pick a word to listen to or practise: ${words.initial[1]}, ${words.medial[1]} or ${words.final[1]}. Passing is fine.`, words.initial[1], words.medial[1], words.final[1], "Pass"),
    check: observe(`Choose to hear ${words.final[1]} with the sound at the end or practise ${words.medial[1]} with the sound in the middle. Passing is fine.`, `Hear ${words.final[1]}`, `Practise ${words.medial[1]}`, "Pass"),
    reteach: `If requested, the partner says ${words.medial[2]} once more at a comfortable pace in their usual dialect.`,
    transfer: observe(`Choose a different word: ${words.initial[2]}, ${words.medial[2]} or ${words.final[2]}. Listen or try it in a short phrase if you want.`),
    assess: observe(`For the sound ${phoneme}, choose to listen, practise, request a different example or pass. The adult records the choice without grading pronunciation.`),
  }));
}

export const ARTICULATION_INTERVENTIONS = (["en-US", "es"] as const).map(locale =>
  buildIntervention({
    flag: "articulationPractice",
    title: locale === "en-US" ? "Articulation practice · English target words" : "Práctica de articulación · Palabras en español",
    ...(locale === "es" ? { locale: "es" as const } : {}),
    band: locale.toLowerCase(),
    grades: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
    subject: "speech",
    routines: articulationRoutines(locale),
    unclaimedPreSymbolic: "This draft uses word examples and records optional practice only. Listening and participation can be recorded separately.",
  })
);
