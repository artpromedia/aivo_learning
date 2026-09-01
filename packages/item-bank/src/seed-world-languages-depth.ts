/**
 * World Languages item bank — K-12 depth seed (honest-coverage completion).
 *
 * Hand-authored Spanish-starter items layered over the generated
 * `WORLD_LANGUAGES_PRODUCTION_ITEMS` baseline so every K-12 band clears
 * the >=3 authored-items bar of `curriculum:coverage`. Scope is honest:
 * these assess a SPANISH starter sequence (Lingua resolves the actual
 * target/home language pair at session start; other target languages
 * need their own item sets).
 *
 * Band ladder mirrors the ACTFL-aligned graphs Lingua references:
 *   K-5  interpretive vocabulary and formulaic phrases (Novice Low)
 *   6-7  memorized interpersonal exchanges (Novice Mid)
 *   8-9  short-text interpretation, present/preterite forms (Novice High)
 *   10   habitual-past forms, main-idea interpretation (Intermediate Low)
 *   11-12 subjunctive triggers, register, discourse connectors
 *         (Intermediate Mid)
 *
 * Skill IDs follow the existing `world_languages.<band>.<skill>` scheme so
 * `gradeBandFromSkillId` attributes each item to the intended band (the
 * first dot-separated `K`/`1`-`12` token wins).
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

const META = {
  source: "AIVO K-12 depth authoring (Sprint: honest coverage completion)",
  scope: "Spanish starter sequence",
  reviewStatus: "engineering-authored",
} as const;

export const WORLD_LANGUAGES_DEPTH_ITEMS: readonly Item[] = [
  // ---- K — interpretive: everyday greetings (Novice Low) ----
  {
    id: "world_languages.K.greetings.adios",
    skillId: "world_languages.K.greetings",
    authoringMeta: { ...META },
    variants: v("world_languages.K.greetings.adios", {
      stem: "Your teacher waves and says '¡Adiós!' as you leave. What does adiós mean?",
      choices: ["Goodbye", "Hello", "Sit down"],
      correctAnswer: "Goodbye",
    }),
  },

  // ---- 1 — interpretive: animal words (Novice Low) ----
  {
    id: "world_languages.1.vocabulary.perro",
    skillId: "world_languages.1.vocabulary",
    authoringMeta: { ...META },
    variants: v("world_languages.1.vocabulary.perro", {
      stem: "Which Spanish word names the animal that barks?",
      choices: ["perro", "gato", "pájaro"],
      correctAnswer: "perro",
    }),
  },

  // ---- 2 — interpretive: number words in a simple story ----
  {
    id: "world_languages.2.numbers.crayons",
    skillId: "world_languages.2.numbers",
    authoringMeta: { ...META },
    variants: v("world_languages.2.numbers.crayons", {
      stem: "Rosa has dos crayons and picks up uno more. Which Spanish number word tells how many she has now?",
      choices: ["tres", "dos", "cuatro"],
      correctAnswer: "tres",
    }),
  },

  // ---- 3 — vocabulary + gender cue: family members ----
  {
    id: "world_languages.3.family.madre",
    skillId: "world_languages.3.family",
    authoringMeta: { ...META },
    variants: v("world_languages.3.family.madre", {
      stem: "Marco introduces the woman who is his mother: 'Ella es mi ___.' Which word completes the sentence?",
      choices: ["madre", "hermano", "abuelo"],
      correctAnswer: "madre",
    }),
  },

  // ---- 4 — calendar words: days of the week ----
  {
    id: "world_languages.4.calendar.despues-martes",
    skillId: "world_languages.4.calendar",
    authoringMeta: { ...META },
    variants: v("world_languages.4.calendar.despues-martes", {
      stem: "Today is martes. Which day of the week comes next?",
      choices: ["miércoles", "lunes", "domingo"],
      correctAnswer: "miércoles",
    }),
  },

  // ---- 5 — interpretive reading: everyday signs ----
  {
    id: "world_languages.5.interpretive.silencio-sign",
    skillId: "world_languages.5.interpretive",
    authoringMeta: { ...META },
    variants: v("world_languages.5.interpretive.silencio-sign", {
      stem: "A sign in the library reads 'Silencio, por favor.' What is the sign asking visitors to do?",
      choices: ["Be quiet", "Wash their hands", "Return their books"],
      correctAnswer: "Be quiet",
    }),
  },

  // ---- 6 — interpersonal: answer a personal question (Novice Mid) ----
  {
    id: "world_languages.6.conversation.de-donde-eres",
    skillId: "world_languages.6.conversation",
    authoringMeta: { ...META },
    variants: v("world_languages.6.conversation.de-donde-eres", {
      stem: "A new classmate asks you, '¿De dónde eres?' Which reply answers the question?",
      choices: ["Soy de Chicago.", "Tengo doce años.", "Me gusta el fútbol."],
      correctAnswer: "Soy de Chicago.",
    }),
  },

  // ---- 7 — interpersonal: transactional request (Novice Mid) ----
  {
    id: "world_languages.7.interpersonal.cafe-order",
    skillId: "world_languages.7.interpersonal",
    authoringMeta: { ...META },
    variants: v("world_languages.7.interpersonal.cafe-order", {
      stem: "At a café in Madrid you want to order a lemonade. Which sentence should you use?",
      choices: [
        "Quisiera una limonada, por favor.",
        "La limonada está muy fría.",
        "¿Dónde está el banco?",
      ],
      correctAnswer: "Quisiera una limonada, por favor.",
    }),
  },
  // ---- 7 — interpretive: read a class schedule (Novice Mid) ----
  {
    id: "world_languages.7.interpretive.horario-ciencias",
    skillId: "world_languages.7.interpretive",
    authoringMeta: { ...META },
    variants: v("world_languages.7.interpretive.horario-ciencias", {
      stem: "A school schedule lists 'ciencias — 10:30'. Which class meets at 10:30?",
      choices: ["Science", "Social studies", "Art"],
      correctAnswer: "Science",
    }),
  },

  // ---- 8 — grammar: present-tense subject agreement (Novice High) ----
  {
    id: "world_languages.8.grammar.ir-plural",
    skillId: "world_languages.8.grammar",
    authoringMeta: { ...META },
    variants: v("world_languages.8.grammar.ir-plural", {
      stem: "Complete the sentence: 'Mis amigos ___ al parque los sábados.'",
      choices: ["van", "va", "vas", "voy"],
      correctAnswer: "van",
    }),
  },
  // ---- 8 — interpretive: reason stated in a short message (Novice High) ----
  {
    id: "world_languages.8.interpretive.tarea-message",
    skillId: "world_languages.8.interpretive",
    authoringMeta: { ...META },
    variants: v("world_languages.8.interpretive.tarea-message", {
      stem: "Read the text message: 'No puedo ir al cine hoy porque tengo mucha tarea.' Why can't the writer go to the movies?",
      choices: [
        "They have a lot of homework",
        "The theater is closed",
        "They are feeling sick",
      ],
      correctAnswer: "They have a lot of homework",
    }),
  },

  // ---- 9 — grammar: preterite of a regular -ar verb (Novice High) ----
  {
    id: "world_languages.9.grammar.preterite-hablar",
    skillId: "world_languages.9.grammar",
    authoringMeta: { ...META },
    variants: v("world_languages.9.grammar.preterite-hablar", {
      stem: "Choose the correct past-tense form: 'Ayer yo ___ con mi abuela por teléfono.'",
      choices: ["hablé", "hablo", "hablaré", "hablando"],
      correctAnswer: "hablé",
    }),
  },
  // ---- 9 — interpersonal: interpret a social invitation (Novice High) ----
  {
    id: "world_languages.9.interpersonal.cena-invitation",
    skillId: "world_languages.9.interpersonal",
    authoringMeta: { ...META },
    variants: v("world_languages.9.interpersonal.cena-invitation", {
      stem: "Your host mother says, '¿Te gustaría cenar con nosotros esta noche?' What is she doing?",
      choices: [
        "Inviting you to dinner",
        "Asking you to cook dinner",
        "Telling you dinner is cancelled",
      ],
      correctAnswer: "Inviting you to dinner",
    }),
  },

  // ---- 10 — grammar: imperfect for habitual past (Intermediate Low) ----
  {
    id: "world_languages.10.grammar.imperfecto-nadar",
    skillId: "world_languages.10.grammar",
    authoringMeta: { ...META },
    variants: v("world_languages.10.grammar.imperfecto-nadar", {
      stem: "Complete the sentence about a repeated childhood activity: 'Cuando era niña, ___ en la playa cada verano.'",
      choices: ["nadaba", "nadé", "nadaré", "nado"],
      correctAnswer: "nadaba",
    }),
  },
  // ---- 10 — interpretive: main idea of an article opening (Intermediate Low) ----
  {
    id: "world_languages.10.interpretive.oaxaca-articulo",
    skillId: "world_languages.10.interpretive",
    authoringMeta: { ...META },
    variants: v("world_languages.10.interpretive.oaxaca-articulo", {
      stem: "An article begins: 'Cada año, miles de turistas visitan Oaxaca para celebrar el Día de los Muertos.' What is the article most likely about?",
      choices: [
        "A holiday celebration that draws visitors to Oaxaca",
        "A recipe for a traditional Oaxacan soup",
        "New rules for airline luggage",
      ],
      correctAnswer: "A holiday celebration that draws visitors to Oaxaca",
    }),
  },

  // ---- 11 — grammar: present subjunctive after a wish (Intermediate Mid) ----
  {
    id: "world_languages.11.grammar.subjuntivo-comer",
    skillId: "world_languages.11.grammar",
    authoringMeta: { ...META },
    variants: v("world_languages.11.grammar.subjuntivo-comer", {
      stem: "Complete the sentence with the correct verb form: 'Mis padres quieren que yo ___ más verduras.'",
      choices: ["coma", "como", "comeré", "comí"],
      correctAnswer: "coma",
    }),
  },
  // ---- 11 — presentational: formal register in writing (Intermediate Mid) ----
  {
    id: "world_languages.11.presentational.registro-formal",
    skillId: "world_languages.11.presentational",
    authoringMeta: { ...META },
    variants: v("world_languages.11.presentational.registro-formal", {
      stem: "You are writing a formal email to a Chilean professor you have never met. Which greeting is most appropriate?",
      choices: [
        "Estimado profesor Ríos:",
        "¡Hola profe! ¿Qué tal?",
        "Oye, tengo una pregunta.",
      ],
      correctAnswer: "Estimado profesor Ríos:",
    }),
  },

  // ---- 12 — interpretive: vocabulary in context (Intermediate Mid) ----
  {
    id: "world_languages.12.interpretive.agotada-contexto",
    skillId: "world_languages.12.interpretive",
    authoringMeta: { ...META },
    variants: v("world_languages.12.interpretive.agotada-contexto", {
      stem: "In the sentence 'Después del examen final, María estaba agotada y se durmió temprano,' what does 'agotada' most nearly mean?",
      choices: ["Exhausted", "Overjoyed", "Confused", "Wealthy"],
      correctAnswer: "Exhausted",
    }),
  },
  // ---- 12 — presentational: discourse connectors (Intermediate Mid) ----
  {
    id: "world_languages.12.presentational.conector-contraste",
    skillId: "world_languages.12.presentational",
    authoringMeta: { ...META },
    variants: v("world_languages.12.presentational.conector-contraste", {
      stem: "In a presentation on recycling you want to add a contrasting point: 'Muchas ciudades reciclan; ___, la contaminación sigue creciendo.' Which connector fits?",
      choices: ["sin embargo", "por eso", "además", "es decir"],
      correctAnswer: "sin embargo",
    }),
  },
];
