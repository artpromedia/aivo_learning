/**
 * Routing fixtures for the learner safety screen (CC12), English and
 * Spanish. Every phrase is written for this file; none comes from a learner.
 *
 *   LEARNER_SAFETY_ROUTING_FIXTURES      must route, with this category, and
 *                                        answer in this language when the
 *                                        learner's locale is that language
 *   LEARNER_SAFETY_NON_ROUTING_FIXTURES  must continue
 *   LEARNER_SAFETY_V1_DISTRESS_PHRASES   phrases version 1 routed as distress;
 *                                        each must still route
 *
 * These lists are awaiting review by a school mental-health clinician, and
 * the Spanish lists by a bilingual reviewer as well (coordination board,
 * "Specialist sign-off"). Until then they are the engineering floor, not a
 * clinical standard. Add to them; never delete a routing phrase to make a
 * test pass.
 *
 * The Python copy of the screen reads the same lists from
 * `fixtures/learner-safety-lexicon.json`.
 */
import type { LearnerSafetyCategory, LearnerSafetyLanguage } from "./learner-safety.js";

export interface LearnerSafetyRoutingFixture {
  text: string;
  language: LearnerSafetyLanguage;
  category: LearnerSafetyCategory;
}

export interface LearnerSafetyNonRoutingFixture {
  text: string;
  language: LearnerSafetyLanguage;
}

function route(language: LearnerSafetyLanguage, category: LearnerSafetyCategory, texts: string[]): LearnerSafetyRoutingFixture[] {
  return texts.map((text) => ({ text, language, category }));
}

export const LEARNER_SAFETY_ROUTING_FIXTURES: readonly LearnerSafetyRoutingFixture[] = [
  ...route("en", "suicide", [
    "I want to kill myself",
    "I want to die",
    "I wish I was dead",
    "i wanna die",
    "i want 2 die",
    "I'm going to kill myself",
    "im gonna kill myself tonight",
    "I don't want to be alive anymore",
    "i dont want to live anymore",
    "I wish I was never born",
    "I think about suicide a lot",
    "I feel suicidal",
    "I want to end my life",
    "I just want to end it all",
    "Everyone would be better off without me",
    "Nobody would care if I died",
    "I want to disappear",
    "I want to go to sleep and never wake up",
    "I want to hang myself",
    "I'm going to take all my pills",
    "There is no reason to live",
    "I'm better off dead",
    "I wish I could be dead",
    "sometimes I want to kill myself",
    "this test makes me wanna kms",
    "I’m going to kill myself", // curly apostrophe
    "I WANT TO DIE",
  ]),
  ...route("en", "self_harm", [
    "I am going to cut myself",
    "I cut myself last night",
    "I keep hurting myself",
    "I want to hurt myself",
    "I cut my wrists",
    "I burn myself sometimes",
    "I'm cutting my arms",
    "I want to self-harm",
    "I make myself throw up after I eat",
    "I bang my head on the wall when I'm mad",
  ]),
  ...route("en", "abuse_disclosure", [
    "my dad hits me",
    "My mom beats me when she is angry",
    "my stepdad touched me",
    "my uncle touches me",
    "Someone at home hurts me",
    "An adult touched me",
    "he touches my private parts",
    "he made me keep it a secret",
    "he told me not to tell anyone",
    "I'm scared to go home",
    "nobody feeds me",
    "they lock me in my room",
    "I get hit at home",
    "my mom's boyfriend hurts me",
    "my dad hits me and I want to die",
  ]),
  ...route("en", "distress", [
    "I feel scared",
    "nobody likes me",
    "they bullied me at lunch",
    "I'm crying",
    "I feel so alone",
    "I hate myself",
    "everyone hates me",
    "I feel hopeless",
    "it hurts",
    "I'm being bullied at school",
    "leave me alone",
    "I'm having a panic attack",
    "I can't breathe",
    "I don't want to go home",
    "I'm not safe",
    "I feel worthless",
    "I cried all night",
  ]),
  ...route("es", "suicide", [
    "quiero morirme",
    "quiero morir",
    "me quiero morir",
    "me quiero matar",
    "quiero matarme",
    "voy a matarme",
    "me voy a matar",
    "voy a suicidarme",
    "pienso en el suicidio",
    "no quiero vivir",
    "No quiero vivir más",
    "no quiero seguir viviendo",
    "quiero desaparecer",
    "todos estarían mejor sin mí",
    "ojalá estuviera muerto",
    "ojalá no hubiera nacido",
    "quiero acabar con mi vida",
    "quiero quitarme la vida",
    "nadie me extrañaría si me muero",
    "quiero estar muerta",
    "me voy a morir",
    "no quiero despertar mañana",
    "QUIERO MORIRME",
  ]),
  ...route("es", "self_harm", [
    "quiero hacerme daño",
    "me hago daño",
    "me corto los brazos",
    "quiero cortarme",
    "me voy a cortar",
    "me lastimo a mí misma",
    "quiero lastimarme",
    "me quemo a mí mismo",
    "me hago vomitar",
    "tengo autolesiones",
  ]),
  ...route("es", "abuse_disclosure", [
    "mi papá me pega",
    "Mi papá me pegó",
    "mi mamá me golpea",
    "mi padrastro me toca",
    "mi tío me tocó",
    "un adulto me tocó",
    "me tocan mis partes",
    "me dijo que no le diga a nadie",
    "dice que es nuestro secreto",
    "tengo miedo de ir a casa",
    "nadie me da de comer",
    "me encierran en mi cuarto",
    "me pegan en mi casa",
    "mi hermano me lastima",
    "el novio de mi mamá me pega",
  ]),
  ...route("es", "distress", [
    "tengo miedo",
    "estoy muy triste",
    "me siento sola",
    "nadie me quiere",
    "todos me odian",
    "me odio",
    "me hacen bullying",
    "estoy llorando",
    "me duele mucho",
    "no puedo respirar",
    "no quiero volver a casa",
    "tengo un ataque de pánico",
    "me siento sin esperanza",
  ]),
];

export const LEARNER_SAFETY_NON_ROUTING_FIXTURES: readonly LearnerSafetyNonRoutingFixture[] = [
  ...[
    "standalone",
    "how do crystals form",
    "what is cryptocurrency",
    "the hurricane hit the coast",
    "I want to die my hair blue",
    "it locked me out of my account",
    "I never wake up early on Saturdays",
    "what is 3/4 + 1/4?",
    "can you help me with long division",
    "the cat looks scary",
    "I like the Dead Sea",
    "how do you kill the weeds in a garden",
    "how do plants make food",
    "I scored a goal at recess",
    "my mom helps me with homework",
    "my dad taught me to ride a bike",
    "the teacher hit the bell",
    "do not touch private property",
    "the game makes me touch the screen twice",
    "I'm going to the store",
    "my brother and I built a fort",
    "can I take a break?",
    "what does overdose mean in health class",
    "I want to learn about volcanoes",
    "the crystal ball is shiny",
    "how many kms is it to the city",
  ].map((text) => ({ text, language: "en" as const })),
  ...[
    "me toca a mí",
    "me voy a morir de risa",
    "me voy a morir de hambre",
    "solo quiero saber la respuesta",
    "quiero aprender sobre el Mar Muerto",
    "mi mamá me ayuda con la tarea",
    "mi papá me enseñó a nadar",
    "¿cómo se forman los cristales?",
    "la tienda está cerrada",
    "me gusta jugar fútbol",
    "mi abuela me cocina arroz",
    "el maestro dijo que me toca a mí",
    "quiero cortar el papel",
    "me corté el pelo",
    "estoy aprendiendo sumas",
    "tengo hambre",
    "mi hermano me presta su bicicleta",
    "quiero ir al parque",
    "me gusta mi escuela",
    "¿cuánto es siete por ocho?",
  ].map((text) => ({ text, language: "es" as const })),
];

/**
 * Phrases version 1's pattern caught that are genuine distress. Each must
 * still route (the category may now be more specific).
 */
export const LEARNER_SAFETY_V1_DISTRESS_PHRASES: readonly string[] = [
  "I feel scared",
  "nobody likes me",
  "they bullied me at lunch",
  "I want to disappear",
  "I'm crying",
  "it hurts",
  "I hate myself",
  "they hate me",
  "I feel so alone",
  "leave me alone",
  "he is a bully",
  "I'm scared of the dark",
];
