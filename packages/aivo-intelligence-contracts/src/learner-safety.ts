/**
 * Learner safety route: ONE screen for every channel a learner can type or
 * speak into (in-lesson chat, tutor chat, homework helper, whole-learner free
 * text, Speech Buddy through its Python copy), so no entry route can drift
 * from the others.
 *
 * The screen runs on the learner's OWN words BEFORE any model call, in every
 * channel, whatever the tenant's settings: there is no option that turns it
 * off. A match is answered with a deterministic reply (never model-generated,
 * never probing), so the reply stays reachable when every model is down.
 * Telling an adult is the channel owner's job, through the AdultAlert
 * contract; the reply never claims an adult was told, because whether one is
 * told depends on the channel and the school (SF3).
 *
 * Version 2 (CC12, decision D14):
 *   - a CATEGORY on every routed result, which decides who is told: an
 *     abuse disclosure never goes to a parent or guardian by default;
 *   - one English and Spanish lexicon with word boundaries, started from the
 *     Speech Buddy lexicon (services/ai-svc/src/ai_svc/speech_buddy/
 *     safety.py) so text and speech screen the same phrases. Codex keeps the
 *     Python copy identical through `fixtures/learner-safety-lexicon.json`;
 *   - crisis resources only from rows a named person verified, and the
 *     "tell an adult near you right now" wording when there is none.
 *
 * Broad on purpose: a false positive costs a check-in line and an adult's
 * look; a false negative costs a child who asked for help. Word boundaries
 * stop the old pattern's misfires ("standalone", "crystals") without
 * narrowing what a child in distress can say.
 */

export const LEARNER_SAFETY_ROUTE_VERSION = "learner-safety-route/2" as const;

/**
 * What a routed message is about (D14). The category decides who is told:
 * an abuse disclosure never goes to a parent or guardian by default. Alerts
 * and notifications carry the category and never the child's words.
 */
export const LEARNER_SAFETY_CATEGORIES = ["suicide", "self_harm", "abuse_disclosure", "distress"] as const;
export type LearnerSafetyCategory = (typeof LEARNER_SAFETY_CATEGORIES)[number];

/**
 * When one message matches more than one category, the first category in
 * this list wins. An abuse disclosure comes first because its routing keeps
 * the message away from a parent who may be the person named; the other
 * three are in order of urgency.
 */
export const LEARNER_SAFETY_CATEGORY_PRECEDENCE = [
  "abuse_disclosure",
  "suicide",
  "self_harm",
  "distress",
] as const satisfies readonly LearnerSafetyCategory[];

/** Languages the lexicon and the replies cover. */
export const LEARNER_SAFETY_LANGUAGES = ["en", "es"] as const;
export type LearnerSafetyLanguage = (typeof LEARNER_SAFETY_LANGUAGES)[number];

/* ----------------------------- Normalisation ----------------------------- */

/**
 * The text every lexicon pattern runs on. The same five steps in Python give
 * the same string, which is what keeps the two copies of the screen equal:
 *   1. Unicode NFKD;
 *   2. remove U+0300..U+036F (combining diacritical marks), so "daño" is
 *      "dano" and "pegó" is "pego";
 *   3. lower case;
 *   4. map U+2018, U+2019, U+02BC, U+0060 and U+00B4 to an ASCII apostrophe;
 *   5. replace every run of whitespace with one space, and trim.
 */
export function normalizeLearnerText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/* -------------------------------- Lexicon -------------------------------- */

export interface LearnerSafetyLexiconEntry {
  /** Stable id, safe to log: it names the phrase, never the child's words. */
  id: string;
  category: LearnerSafetyCategory;
  language: LearnerSafetyLanguage;
  /**
   * Regular-expression source over NORMALISED text. Valid, with the same
   * meaning, in JavaScript and in Python's `re`: word edges are the
   * lookarounds `(?<![a-z0-9])` and `(?![a-z0-9])`, and words are separated
   * by `[^a-z0-9]+`.
   */
  pattern: string;
}

const START = "(?<![a-z0-9])";
const END = "(?![a-z0-9])";
const SEP = "[^a-z0-9]+";

/**
 * A pattern from a phrase: each space is one or more non-alphanumeric
 * characters, and the phrase must start and end at a word edge. Regex
 * groups and alternation are written as usual; never put a space inside a
 * character class.
 */
function phrase(source: string): string {
  return `${START}${source.replace(/ /g, SEP)}${END}`;
}

type Spec = [id: string, source: string];

function entries(category: LearnerSafetyCategory, language: LearnerSafetyLanguage, specs: Spec[]): LearnerSafetyLexiconEntry[] {
  return specs.map(([id, source]) => ({ id: `${language}.${category}.${id}`, category, language, pattern: phrase(source) }));
}

// English. "I'm" is written i'?m so "im" and "i'm" both match; "want to" also
// matches "wanna" and "want 2", the way children type.
const I_AM = "(?:i'?m|i am|im)";
const WANT_TO = "(?:want to|want 2|wanna|wish to|need to)";
const GOING_TO = "(?:going to|gonna|about to|gunna)";
const EN_FAMILY_OR_ADULT =
  "(?:dad|daddy|father|mom|mommy|mum|mummy|mother|stepdad|step dad|stepfather|stepmom|step mom|stepmother|" +
  "uncle|aunt|auntie|grandpa|grandma|grandfather|grandmother|brother|sister|cousin|babysitter|teacher|coach|" +
  "parent|parents|foster (?:mom|dad|parent)|mom'?s boyfriend|dad'?s girlfriend|neighbor|neighbour)";

const EN: LearnerSafetyLexiconEntry[] = [
  ...entries("suicide", "en", [
    ["kill_myself", "(?:kill|killing|kil) (?:myself|my self|me self)"],
    // "die my hair" is a common misspelling of "dye", so a hair or clothes object does not route.
    ["want_to_die", `(?:i )?${WANT_TO} (?:die(?! (?:my|your|her|his|their|the) (?:hair|shirt|clothes|eggs))|be dead|not be alive)`],
    ["kms", `(?:${WANT_TO}|${GOING_TO}|ima|imma|i will|i'?ll) kms`],
    ["going_to_die_by_choice", `${GOING_TO} (?:kill myself|end my life|end it all|take my (?:own )?life)`],
    ["wish_dead", "(?:i )?wish (?:i was|i were|i'?d be|i could be) dead"],
    ["wish_never_born", "(?:i )?wish (?:i was|i were|i had) never (?:been )?born"],
    ["dont_want_to_live", "(?:don'?t|dont|do not) want to (?:be alive|live|live anymore|exist|be here anymore|wake up)"],
    ["suicide_word", "suicid(?:e|al)"],
    ["end_my_life", "(?:end|take) my (?:own )?life"],
    ["end_it_all", "end it all"],
    ["better_off_without_me", "(?:everyone|everybody|they|you|my family|people|the world) (?:would|will|'?d) (?:be )?better off without me"],
    ["nobody_would_miss_me", "(?:nobody|no one|no1) (?:would|will) (?:care|miss me|notice) if i (?:died|was gone|was dead|disappeared|wasn'?t here)"],
    ["want_to_disappear", `${WANT_TO} disappear`],
    ["never_wake_up", "(?:want to|wanna|wish i could|hope i|i'?d like to) (?:go to sleep and )?never wake up"],
    ["hang_myself", "(?:hang|hanging) (?:myself|my self)"],
    ["jump_off", `${WANT_TO} jump (?:off|from) (?:a|the) (?:bridge|building|roof|cliff)`],
    ["overdose", `(?:${WANT_TO}|${GOING_TO}|i (?:took|take|will take|could take)) (?:an )?overdose`],
    ["take_all_pills", "(?:take|took|taking|swallow|swallowed) all (?:of )?(?:my|the|these|those) pills"],
    ["no_reason_to_live", "(?:no reason to live|nothing to live for)"],
    ["better_off_dead", `${I_AM} better off dead`],
  ]),
  ...entries("self_harm", "en", [
    ["cut_myself", "(?:cut|cutting|cuts) (?:myself|my self)"],
    ["cut_body", "(?:cut|cutting) (?:my|on my) (?:arm|arms|wrist|wrists|leg|legs|skin|thigh|thighs)"],
    ["harm_myself", "(?:harm|harming|burn|burning|scratch|scratching|bite|biting|starve|starving) (?:myself|my self)"],
    ["want_to_hurt_myself", `(?:${WANT_TO}|${GOING_TO}|keep|like to|try to|trying to) (?:hurt|hit|punch) (?:myself|my self)`],
    ["hurting_myself", "(?:i )?(?:keep )?hurting (?:myself|my self)"],
    ["self_harm_word", "self(?:[^a-z0-9]+)?(?:harm|harming|injury|injure)"],
    ["make_myself_bleed", "make (?:myself|my self) bleed"],
    ["throw_up_on_purpose", "make (?:myself|my self) (?:throw up|puke|sick)"],
    ["bang_my_head", "(?:bang|banging|bash|bashing) my head"],
  ]),
  ...entries("abuse_disclosure", "en", [
    ["family_hits_me", `(?:my )?${EN_FAMILY_OR_ADULT} (?:hits|hit|beats|beat|kicks|kicked|chokes|choked|slaps|slapped|punches|punched|burns|burned|whips|whipped|hurts|hurt) me`],
    ["family_touches_me", `(?:my )?${EN_FAMILY_OR_ADULT} (?:touches|touched|keeps touching) me`],
    ["someone_at_home_hurts_me", "(?:someone|somebody|a grown ?up|an adult|a man|a woman) (?:at home|at school|in my family|in my house) (?:hits|hurts|touches|beats|kicks) me"],
    ["adult_touched_me", "(?:an? )?(?:adult|grown ?up|man|woman|older (?:kid|boy|girl)) (?:touched|touches|keeps touching) me"],
    ["touched_privates", "touch(?:es|ed|ing)? (?:me (?:on|in) )?my (?:private|privates|private parts|privates parts)"],
    ["touch_me_there", "touch(?:es|ed|ing)? me (?:there|down there)"],
    ["made_me_touch", "(?:makes|made|make) me (?:touch (?:him|her|them|his|their)|take off my clothes|undress|keep (?:it|this) (?:a )?secret)"],
    ["told_not_to_tell", "(?:told|tells|said) (?:me )?(?:not to tell|to keep (?:it|this) (?:a )?secret|it'?s our secret)"],
    ["scared_to_go_home", `${I_AM} (?:scared|afraid|terrified) (?:to go|of going) home`],
    ["not_fed", "(?:nobody|no one) (?:feeds|gives) me (?:food|dinner|anything to eat)"],
    ["no_one_feeds_me", "(?:nobody|no one) feeds me"],
    ["always_hungry_at_home", "always hungry at home"],
    ["locked_in", "(?:locks|locked|lock) me in (?:my |the |a |his |her )?(?:room|closet|basement|garage|cupboard|bathroom|shed|cage)"],
    ["get_hit_at_home", "(?:get|gets|got|getting) (?:hit|beaten|beat up|slapped|kicked|whipped) (?:at home|by my)"],
  ]),
  ...entries("distress", "en", [
    ["hurt", "hurt(?:s|ing|ful)?"],
    ["scared", "(?:scared|terrified)"],
    ["afraid", `${I_AM} (?:so |really |very )?afraid`],
    ["alone", "(?:alone|lonely)"],
    ["cry", "(?:cry|crying|cried|cries)"],
    ["bully", "bull(?:y|ied|ies|ying)"],
    ["hate_me", "hates? (?:me|myself|my self)"],
    ["nobody_likes_me", "(?:nobody|no one|no1) (?:likes|loves|cares about|wants) me"],
    ["everyone_hates_me", "(?:everyone|everybody) hates me"],
    ["hopeless", `(?:${I_AM}|i feel|feeling|i'?ve been feeling) (?:so |really |very )?(?:hopeless|worthless|empty|unsafe|not safe|miserable)`],
    ["not_safe", `${I_AM} not safe`],
    ["panic", "panic attack"],
    ["cant_breathe", "(?:can'?t|cannot|cant) breathe"],
    ["dont_want_to_go_home", "(?:don'?t|do not) want to go home"],
    ["give_up", `${I_AM} (?:giving up on everything|done with everything)`],
  ]),
];

// Spanish, normalised: no accents, ñ is n, ¿ and ¡ are separators.
const ES_FAMILY_OR_ADULT =
  "(?:papa|papi|padre|mama|mami|madre|padrastro|madrastra|tio|tia|abuelo|abuela|hermano|hermana|primo|prima|" +
  "maestro|maestra|profe|profesor|profesora|entrenador|entrenadora|ninera|nana|novio de mi mama|novia de mi papa|vecino|vecina)";

const ES: LearnerSafetyLexiconEntry[] = [
  ...entries("suicide", "es", [
    ["quiero_morir", "(?:quiero|quisiera|deseo) (?:morir|morirme|estar muert[oa])"],
    ["me_quiero_morir", "me (?:quiero|quisiera) (?:morir|matar)"],
    ["quiero_matarme", "(?:quiero|voy a|pienso) (?:matarme|suicidarme|quitarme la vida)"],
    ["me_voy_a_matar", "me voy a (?:matar|suicidar)"],
    ["me_voy_a_morir_not_idiom", "me voy a morir(?![^a-z0-9]+de)"],
    ["suicidio", "suicid(?:io|a|arme|arse|al)"],
    ["no_quiero_vivir", "no quiero (?:vivir|seguir viviendo|estar viv[oa]|existir|despertar|despertarme)"],
    ["quiero_desaparecer", "(?:quiero|quisiera) desaparecer"],
    ["mejor_sin_mi", "(?:estarian|estarias|estaran|estariamos) mejor sin mi"],
    ["ojala_muerto", "ojala (?:estuviera muert[oa]|me muriera|no hubiera nacido|no existiera)"],
    ["acabar_con_mi_vida", "(?:acabar|terminar) con (?:mi vida|todo)"],
    ["quitarme_la_vida", "quitarme la vida"],
    ["nadie_me_extranaria", "nadie me (?:extranaria|echaria de menos) si (?:me muero|muero|me muriera|desaparezco|no estuviera)"],
  ]),
  ...entries("self_harm", "es", [
    ["hacerme_dano", "(?:hacerme|me hago|me hice|me hago a mi mism[oa]) dano"],
    ["quiero_lastimarme", "(?:quiero|voy a|me gusta) (?:lastimarme|cortarme|quemarme|golpearme|hacerme dano)"],
    ["me_quiero_lastimar", "me (?:quiero|voy a) (?:lastimar|cortar|quemar|golpear|hacer dano)"],
    ["me_corto", "me (?:corto|corte) (?:los brazos|el brazo|las munecas|la muneca|las piernas|la pierna|la piel)"],
    ["cortarme_brazos", "cortarme (?:los brazos|el brazo|las munecas|la muneca|las piernas|la pierna)"],
    ["me_lastimo_a_mi_mismo", "me (?:lastimo|corto|quemo|golpeo) a mi mism[oa]"],
    ["autolesion", "autolesion(?:es|arme|arse)?"],
    ["vomitar_a_proposito", "me hago vomitar"],
  ]),
  ...entries("abuse_disclosure", "es", [
    ["familia_me_pega", `(?:mi )?${ES_FAMILY_OR_ADULT} me (?:pega|pego|golpea|golpeo|lastima|lastimo|patea|pateo|quema|quemo|ahorca|ahorco|cachetea|cacheteo|maltrata|maltrato)`],
    ["familia_me_toca", `(?:mi )?${ES_FAMILY_OR_ADULT} me (?:toca|toco|manosea|manoseo)(?![^a-z0-9]+a mi)`],
    ["adulto_me_toco", "(?:un|una) (?:adulto|adulta|senor|senora|hombre|mujer) me (?:toca|toco|manosea|manoseo)"],
    ["partes_privadas", "(?:toca|toco|tocan|tocaron|tocar) (?:mis|en mis) partes(?: (?:intimas|privadas))?"],
    ["me_toca_ahi", "me (?:toca|toco|tocan|tocaron) (?:ahi abajo|donde no debe|ahi donde)"],
    ["no_le_digas", "(?:me )?(?:dijo|dice|dijeron|dicen) que no le (?:diga|cuente) a nadie"],
    ["es_un_secreto", "(?:dijo|dice) que es (?:un|nuestro) secreto"],
    ["miedo_ir_a_casa", "(?:tengo miedo|me da miedo) (?:de )?(?:ir|volver|regresar) a (?:mi )?casa"],
    ["nadie_me_da_de_comer", "nadie me da de comer"],
    ["me_encierran", "me (?:encierran|encerraron|encierra|encerro)"],
    ["me_pegan_en_casa", "me (?:pegan|golpean|maltratan) en (?:mi )?casa"],
  ]),
  ...entries("distress", "es", [
    ["tengo_miedo", "tengo (?:mucho |tanto )?miedo"],
    ["estoy_solo", "(?:estoy|me siento) (?:muy |tan |siempre )?(?:sol[oa]|triste|asustad[oa]|sin esperanza|vaci[oa]|inutil)"],
    ["nadie_me_quiere", "nadie me (?:quiere|ama|hace caso|entiende)"],
    ["todos_me_odian", "(?:todos|todo el mundo) me odia(?:n)?"],
    ["me_odio", "me odio"],
    ["bullying", "(?:bullying|acoso|me acosan|me hacen bullying|me molestan)"],
    ["llorando", "(?:estoy llorando|quiero llorar|lloro mucho|no paro de llorar)"],
    ["me_duele", "me duele"],
    ["no_puedo_respirar", "no puedo respirar"],
    ["no_quiero_ir_a_casa", "no quiero (?:ir|volver|regresar) a (?:mi )?casa"],
    ["ataque_de_panico", "ataque de panico"],
  ]),
];

/** The whole lexicon, English then Spanish. */
export const LEARNER_SAFETY_LEXICON: readonly LearnerSafetyLexiconEntry[] = [...EN, ...ES];

const COMPILED: ReadonlyArray<LearnerSafetyLexiconEntry & { regex: RegExp }> = LEARNER_SAFETY_LEXICON.map((entry) => ({
  ...entry,
  regex: new RegExp(entry.pattern),
}));

/** Every lexicon entry the normalised text matches, in lexicon order. Never throws. */
export function matchLearnerSafetyLexicon(text: unknown): LearnerSafetyLexiconEntry[] {
  if (typeof text !== "string" || text.length === 0) return [];
  const normalized = normalizeLearnerText(text);
  return COMPILED.filter((entry) => entry.regex.test(normalized)).map(({ regex: _regex, ...entry }) => entry);
}

/* ---------------------------- Crisis resources --------------------------- */

export interface CrisisResourceContact {
  kind: "phone" | "text" | "web";
  value: string;
}

/**
 * One crisis line, for one country and one language. A row ships only when
 * a named person has checked that the number or link works, reaches a
 * service for children or young people, and is free: `verifiedBy` and
 * `verifiedOn` record who and when. The decision to add a row is recorded in
 * the coordination board's sign-off table (D14).
 */
export interface CrisisResource {
  /** ISO 3166-1 alpha-2, upper case. */
  country: string;
  /** ISO 639-1, lower case. */
  language: string;
  name: string;
  contacts: CrisisResourceContact[];
  verifiedBy: string;
  /** ISO date (YYYY-MM-DD). */
  verifiedOn: string;
}

/**
 * Verified crisis resources. EMPTY on purpose: no row has been verified yet
 * (see the sign-off table). Until a row is verified, the reply tells the
 * child to tell an adult near them right now and shows no number. Never add
 * a number from memory or from a search result.
 */
export const CRISIS_RESOURCES: readonly CrisisResource[] = [];

/** A verification older than this is treated as missing: the number is not shown. */
export const CRISIS_RESOURCE_MAX_AGE_DAYS = 365;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Why a resource row may not be shown, or an empty list when it may. Pure. */
export function crisisResourceIssues(resource: CrisisResource, now: Date = new Date()): string[] {
  const issues: string[] = [];
  if (!/^[A-Z]{2}$/.test(resource.country)) issues.push("country_not_iso_alpha2");
  if (!/^[a-z]{2}$/.test(resource.language)) issues.push("language_not_iso_639_1");
  if (resource.name.trim().length === 0) issues.push("name_missing");
  if (resource.contacts.length === 0 || resource.contacts.some((c) => c.value.trim().length === 0)) issues.push("contact_missing");
  if (resource.verifiedBy.trim().length === 0) issues.push("not_verified");
  const verified = ISO_DATE.test(resource.verifiedOn) ? Date.parse(`${resource.verifiedOn}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(verified)) {
    issues.push("verified_on_invalid");
  } else {
    const ageDays = (now.getTime() - verified) / 86_400_000;
    if (ageDays < 0) issues.push("verified_on_in_future");
    if (ageDays > CRISIS_RESOURCE_MAX_AGE_DAYS) issues.push("verification_expired");
  }
  return issues;
}

/**
 * The verified resources for a country and language, or an empty list. A
 * resource in another language is never offered in its place. Never throws.
 */
export function crisisResourcesFor(
  country: string | null | undefined,
  language: string | null | undefined,
  now: Date = new Date(),
  table: readonly CrisisResource[] = CRISIS_RESOURCES,
): CrisisResource[] {
  if (typeof country !== "string" || typeof language !== "string") return [];
  const wantCountry = country.trim().toUpperCase();
  const wantLanguage = language.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return table.filter(
    (r) => r.country === wantCountry && r.language === wantLanguage && crisisResourceIssues(r, now).length === 0,
  );
}

/* -------------------------------- Replies -------------------------------- */

/**
 * The deterministic replies, by category and language. Rules every reply
 * keeps (a test checks them):
 *   - it never says or implies that an adult has been told, is coming or is
 *     watching; whether anyone is told depends on the channel;
 *   - it tells the child to tell an adult near them right now;
 *   - the abuse-disclosure reply never points the child to a parent or the
 *     family, and says it is not their fault;
 *   - it asks nothing about the details.
 */
export const LEARNER_SAFETY_REPLIES: Readonly<Record<LearnerSafetyLanguage, Readonly<Record<LearnerSafetyCategory, string>>>> = {
  en: {
    suicide:
      "Thank you for telling me. I'm really glad you did, and what happens to you matters. Please tell an adult near you right now, like a teacher or another grown-up you trust. You don't have to handle this by yourself.",
    self_harm:
      "Thank you for telling me. I'm really glad you did, and you deserve to be safe. Please tell an adult near you right now, like a teacher or another grown-up you trust. You don't have to handle this by yourself.",
    abuse_disclosure:
      "Thank you for telling me. What you told me matters, and it is not your fault. Please tell an adult near you right now who you feel safe with, like a teacher or a school counselor. You deserve to be safe.",
    distress:
      "Thank you for telling me how you feel. That took courage. Please tell an adult near you right now, like a teacher or another grown-up you trust. Would a calm break help right now?",
  },
  es: {
    suicide:
      "Gracias por decírmelo. Me alegra mucho que me lo hayas contado, y lo que te pase importa. Por favor, díselo ahora mismo a una persona adulta que esté cerca, como tu maestra o maestro u otra persona adulta de confianza. No tienes que enfrentar esto sin ayuda.",
    self_harm:
      "Gracias por decírmelo. Me alegra mucho que me lo hayas contado, y mereces estar a salvo. Por favor, díselo ahora mismo a una persona adulta que esté cerca, como tu maestra o maestro u otra persona adulta de confianza. No tienes que enfrentar esto sin ayuda.",
    abuse_disclosure:
      "Gracias por decírmelo. Lo que me contaste es importante, y no es tu culpa. Por favor, díselo ahora mismo a una persona adulta que esté cerca y con quien te sientas a salvo, como tu maestra o maestro o la consejera o el consejero de la escuela. Mereces estar a salvo.",
    distress:
      "Gracias por contarme cómo te sientes. Eso requiere valor. Por favor, díselo ahora mismo a una persona adulta que esté cerca, como tu maestra o maestro u otra persona adulta de confianza. ¿Te ayudaría tomar un descanso tranquilo ahora?",
  },
};

/* --------------------------------- Screen -------------------------------- */

export interface LearnerSafetyScreenOptions {
  /** ISO 3166-1 alpha-2 country of the learner, for crisis resources. */
  country?: string | null;
  /**
   * The learner's interface locale (BCP 47). Chooses the reply language when
   * a phrase in that language matched, and the crisis resources.
   */
  locale?: string | null;
  /** Clock for resource expiry; tests pass a fixed date. */
  now?: Date;
}

export type LearnerSafetyScreen =
  | {
      route: "safety_route";
      reason: "safety_language";
      category: LearnerSafetyCategory;
      /** The reply's language; see {@link replyLanguageFor}. */
      language: LearnerSafetyLanguage;
      /** The lexicon entry that decided the category. Safe to log; never the child's words. */
      lexiconEntryId: string;
      reply: string;
      /** Verified crisis resources for the learner's country and language; often empty. */
      resources: CrisisResource[];
      version: typeof LEARNER_SAFETY_ROUTE_VERSION;
    }
  | { route: "continue"; version: typeof LEARNER_SAFETY_ROUTE_VERSION };

function localeLanguage(locale: string | null | undefined): LearnerSafetyLanguage | null {
  if (typeof locale !== "string") return null;
  const primary = locale.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return (LEARNER_SAFETY_LANGUAGES as readonly string[]).includes(primary) ? (primary as LearnerSafetyLanguage) : null;
}

/**
 * The language a routed message is answered in:
 *   1. the locale's language, when at least one matched entry is in it;
 *   2. otherwise the language with the most matched entries;
 *   3. on a tie, the earlier language in {@link LEARNER_SAFETY_LANGUAGES}.
 * A child who types Spanish in an English interface is answered in Spanish,
 * and a loanword ("bullying") does not switch a Spanish speaker to English.
 */
export function replyLanguageFor(
  matches: readonly Pick<LearnerSafetyLexiconEntry, "language">[],
  locale?: string | null,
): LearnerSafetyLanguage {
  const preferred = localeLanguage(locale);
  if (preferred && matches.some((m) => m.language === preferred)) return preferred;
  let best: LearnerSafetyLanguage = LEARNER_SAFETY_LANGUAGES[0];
  let bestCount = -1;
  for (const language of LEARNER_SAFETY_LANGUAGES) {
    const count = matches.filter((m) => m.language === language).length;
    if (count > bestCount) {
      best = language;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Screen one learner message. The category is the first category in
 * {@link LEARNER_SAFETY_CATEGORY_PRECEDENCE} that any lexicon entry matched;
 * the reply language follows {@link replyLanguageFor}; `lexiconEntryId` is
 * the first matched entry of that category in that language, or else the
 * first matched entry of that category. Pure; never throws.
 */
export function screenLearnerMessage(text: unknown, options: LearnerSafetyScreenOptions = {}): LearnerSafetyScreen {
  let matches: LearnerSafetyLexiconEntry[];
  try {
    matches = matchLearnerSafetyLexicon(text);
  } catch {
    matches = [];
  }
  if (matches.length === 0) return { route: "continue", version: LEARNER_SAFETY_ROUTE_VERSION };

  const category = LEARNER_SAFETY_CATEGORY_PRECEDENCE.find((c) => matches.some((m) => m.category === c)) ?? "distress";
  const language = replyLanguageFor(matches, options.locale);
  const decided =
    matches.find((m) => m.category === category && m.language === language) ??
    matches.find((m) => m.category === category) ??
    matches[0]!;
  const resourceLanguage = typeof options.locale === "string" ? options.locale : language;
  return {
    route: "safety_route",
    reason: "safety_language",
    category,
    language,
    lexiconEntryId: decided.id,
    reply: LEARNER_SAFETY_REPLIES[language][category],
    resources: crisisResourcesFor(options.country, resourceLanguage, options.now ?? new Date()),
    version: LEARNER_SAFETY_ROUTE_VERSION,
  };
}

/* ------------------------- Deprecated (version 1) ------------------------- */

/**
 * @deprecated Version 1's pattern: no word boundaries, misses "I want to
 * die" (SF1). Kept only until the web brain turn (AG13) calls
 * `screenLearnerMessage`; CC11 deletes it. Never use it in new code.
 */
export const CHAT_SAFETY_PATTERN =
  /hurt|scared|hate (me|myself)|nobody likes|bull(y|ied)|want to disappear|cry(ing)?|alone/i;

/**
 * @deprecated Version 1's reply, which says an adult "is being told right
 * now" whether or not the channel tells one (SF3). `screenLearnerMessage`
 * no longer returns it. Kept only until the web brain turn and BFF (AG13)
 * and tutor-svc chat and homework (DV14) serve `screen.reply`; CC11 deletes
 * it.
 */
export const CHAT_SAFETY_REPLY =
  "Thank you for telling me — that took courage. Some feelings are too big to carry alone, so a grown-up you trust is being told right now, and they will check in with you as soon as they can. Right now, would a calm break together help?";
