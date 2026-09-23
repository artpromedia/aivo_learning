// =============================================================================
// public-scope-claims.mjs — P11 public-copy rules for launch scope. Pure.
// -----------------------------------------------------------------------------
// Consumed by the public-claims release gate (scripts/check-public-claims.mjs)
// for every line in PUBLIC scope (marketing / trust / footer namespaces,
// marketing pages and components, store listings, Help Center content):
//
//   P0  universal coverage — "all curricula", "every state standard", "any
//       grade", "every language" … (the launch covers exactly what the
//       launch coverage matrix qualifies; nothing is universal);
//   P0  diagnostic / autism-test equivalence — Aivo's assessment is an
//       educational learning profile, never a substitute for, equivalent of
//       or screen for a clinical diagnosis;
//   P0  savings claims — cost or time savings against tutoring, therapy,
//       evaluations or staff time (no study measures any; the plan catalog's
//       household price reductions are pricing, not a savings claim);
//   P0  provider / model internals — vendor model names, serving runtimes,
//       adapters and training internals stay out of public copy (the public
//       name is "Aivo Adaptive Learning Engine"; the subprocessor register on
//       the legal pages is the one required disclosure and is exempt);
//   P0  Free claim drift — public copy may describe Free only as the product
//       defines it ($0, no card: packages/billing-entitlements/src/plans.ts);
//   P1  unregistered coverage — a coverage-bearing phrase (grade band or
//       grade level, subject or language count, curriculum name, offline
//       capability, functioning level, neurodivergent learner profile) that no
//       `advertisedClaims` entry of the launch coverage matrix explains. A
//       claim explains a phrase only when its own pattern matches THAT phrase
//       (overlapping span), it is registered for the phrase's dimension, and
//       for the surface the line is published on (web vs the mobile store
//       listing): one registered phrase never vouches for another on the same
//       line.
//
// A MATCH preceded (within the same clause) by an explicit denial ("does not",
// "never", "is not a …") is exempt from the P0 capability rules. The denial
// must negate the matched phrase itself: a line that opens with "No." and then
// claims universal coverage ("No. Aivo works alongside whatever curriculum you
// lead") is still a universal claim. The Free rules apply the same per-match
// test to each contradiction ("requires a card, and it is not a trial" is
// still a card requirement), sentence by sentence, for every Free subject —
// the named plan AND a "start / get started / try … free" call to action.
// =============================================================================

/** Coverage universality — any language the public catalogues ship. */
export const UNIVERSAL_COVERAGE_CLAIMS = Object.freeze([
  { re: /\b(all|every|any)\s+(the\s+)?(curricul(a|um|ums)|syllab(i|us|uses)|(state|national|school|district)\s+standards?|standards|educational\s+frameworks?|frameworks?)\b/i, label: "universal curriculum/standards coverage" },
  { re: /\b(aligned|mapped|matched)\s+(to|with)\s+(all|every|any)\s+(curricul|standard|syllab|framework)/i, label: "alignment to every curriculum/standard" },
  { re: /\b(every|any|all)\s+(grades?|grade\s+levels?|age\s+groups?|age\s+ranges?)\b/i, label: "universal grade/age coverage" },
  { re: /\b(every|any|all)\s+(languages?|countr(y|ies)|school\s+systems?)\b/i, label: "universal language/country coverage" },
  { re: /\b(whatever|no matter (what|which))\s+(curriculum|grade|language|standard)/i, label: "universal coverage (whatever/no matter which)" },
  { re: /\b(any|every)\s+learning\s+(need|difference|disabilit(y|ies))\b/i, label: "universal learning-need coverage" },
  { re: /\b(whatever|no\s+matter\s+(what|which|how))\s+(their|your|a|the|each)?\s*(child['’]s\s+|learner['’]s\s+|student['’]s\s+)?(needs?|learning\s+(needs?|differences?|styles?|profiles?)|abilit(y|ies)|diagnos(is|es)|challenges?|disabilit(y|ies))\b/i, label: "universal learning-need coverage (whatever their needs)" },
  // Coverage of every subject ("covers every subject", "any school subject") —
  // not the catalogue entitlement "Premium unlocks every subject".
  { re: /\b(covers?|covering|teach(es|ing)?|tutors?\s+in|helps?\s+with|supports?|supporting)\s+(every|any|all)\s+(the\s+)?(subjects?|school\s+subjects?|academic\s+subjects?|disciplines?)\b|\b(every|any|all)\s+(the\s+)?(school|academic)\s+subjects?\b/i, label: "universal subject coverage" },
  // es / fr / de / pt
  { re: /\b(todos\s+los|cualquier)\s+(planes\s+de\s+estudio|curr[ií]culos?|programas?\s+de\s+estudio|est[áa]ndares)\b/i, label: "universal curriculum coverage (es)" },
  { re: /\b(tous\s+les|n['’]importe\s+quel)\s+(programmes?|curricul(a|ums?)|r[ée]f[ée]rentiels?)\b/i, label: "universal curriculum coverage (fr)" },
  { re: /\b(alle|jeden|jedem)\s+(Lehrpl[äa]ne?|Curricul(a|um)|Bildungsstandards?)\b/i, label: "universal curriculum coverage (de)" },
  { re: /\b(todos\s+os|qualquer)\s+(curr[íi]culos?|programas?\s+curriculares?|padr[õo]es)\b/i, label: "universal curriculum coverage (pt)" },
  // zh / ja / ko / ar / hi (no word boundaries in CJK scripts)
  { re: /无论[^。，,]{0,8}(哪|什么)[^。，,]{0,4}课程|(所有|任何|任意)(的)?课程(体系)?/u, label: "universal curriculum coverage (zh)" },
  { re: /(どんな|あらゆる|すべての|全ての|いかなる)カリキュラム/u, label: "universal curriculum coverage (ja)" },
  { re: /(어떤|모든|어느)\s?교육과정(과도|이든|에도|을|이)?/u, label: "universal curriculum coverage (ko)" },
  { re: /(أي|جميع|كل)\s+(ال)?(منهج|مناهج)/u, label: "universal curriculum coverage (ar)" },
  { re: /(किसी\s+भी|सभी|हर)\s+पाठ्यक्रम/u, label: "universal curriculum coverage (hi)" },
]);

/** Diagnostic equivalence: an educational profile is never a clinical instrument. */
export const DIAGNOSTIC_EQUIVALENCE_CLAIMS = Object.freeze([
  { re: /\b(replaces?|replacing|substitutes?\s+for|equivalent\s+to|as\s+(accurate|good|reliable|valid)\s+as|same\s+as|instead\s+of|no\s+need\s+for)\s+(an?\s+|the\s+|a\s+formal\s+)?(autism|adhd|dyslexia|clinical|medical|diagnostic|psycho-?educational|psychological|developmental|neuropsychological)\s+(tests?|testing|evaluations?|assessments?|screen(ing|ers?)?|diagnos(is|es))\b/i, label: "diagnostic/autism-test equivalence" },
  { re: /\b(screens?|screening|tests?|testing)\s+(your\s+child\s+|children\s+|kids\s+|learners\s+|students\s+)?for\s+(autism|adhd|dyslexia|dyscalculia|learning\s+disabilit(y|ies)|developmental\s+delays?)\b/i, label: "screening for a clinical condition" },
  { re: /\b(identif(y|ies|ying)|detect(s|ing)?|diagnos(e|es|ing))\s+(signs\s+of\s+)?(autism|adhd|dyslexia|dyscalculia|learning\s+disabilit(y|ies))\b/i, label: "identifies a clinical condition" },
  { re: /\b(autism|adhd|dyslexia)\s+(test|screener|screening\s+tool|diagnostic)\b/i, label: "autism/ADHD/dyslexia test" },
  { re: /\b(clinically\s+validated|clinical[- ]grade|diagnostic[- ]grade)\s+(assessment|screen(ing|er)?|evaluation|test)\b/i, label: "clinical-grade assessment" },
  { re: /\b(alternative\s+to|in\s+place\s+of|stand[- ]?in\s+for|swap\s+for|skip(ping)?)\s+(an?\s+|the\s+|your\s+child['’]s\s+)?(formal\s+)?(autism|adhd|dyslexia|dyscalculia|clinical|medical|diagnostic|psycho-?educational|psychological|developmental|neuropsychological)\s+(tests?|testing|evaluations?|assessments?|screen(ing|ers?)?|diagnos(is|es))\b/i, label: "alternative to a clinical evaluation" },
  { re: /\b(tells?\s+(you\s+)?|find\s+out\s+|know\s+|determines?\s+|confirms?\s+|shows?\s+(you\s+)?|reveals?\s+|learn\s+)(whether|if)\s+(your\s+|a\s+|the\s+)?(child|son|daughter|kid|learner|student)\s+(is|has|might\s+(be|have)|may\s+(be|have))\s+(autistic|autism|on\s+the\s+(autism\s+)?spectrum|dyslexic|dyslexia|adhd|dyscalculia|a\s+learning\s+disabilit(y|ies))\b/i, label: "tells whether a child has a clinical condition" },
  { re: /\b(sustituye|reemplaza|equivale\s+a)\s+(una?\s+)?(evaluaci[óo]n|diagn[óo]stico|prueba)\s+(cl[íi]nic|de\s+autismo|m[ée]dic)/i, label: "diagnostic equivalence (es)" },
  { re: /\b(remplace|[ée]quivaut\s+[àa])\s+(un\s+|une\s+)?(diagnostic|[ée]valuation|test)\s+(clinique|m[ée]dical|de\s+l['’]autisme)/i, label: "diagnostic equivalence (fr)" },
]);

/** Savings against an external alternative or staff/parent time. */
export const SAVINGS_CLAIMS = Object.freeze([
  { re: /\b(cheaper|less\s+expensive|more\s+affordable)\s+than\s+(an?\s+|the\s+)?(private\s+)?(tutor(s|ing)?|therap(y|ist|ists)|specialists?|evaluations?|learning\s+cent(er|re)s?|clinics?)\b/i, label: "cheaper-than-alternative claim" },
  { re: /\b(save[sd]?|saving)\s+(you\s+|families\s+|parents\s+|teachers\s+|schools\s+|districts\s+|staff\s+)?(\$\s?[\d,]+|hundreds|thousands|up\s+to\s+\$|\d+\s*%\s+on\s+(tutoring|therapy)|\d+\s*(hours?|hrs?|minutes)\b)/i, label: "quantified savings claim" },
  { re: /\b(save[sd]?|saving|cuts?|cutting|reduces?|reducing|lowers?|lowering)\s+(your\s+|the\s+)?(tutoring|therapy|therapist|specialist|evaluation|staffing|prep(aration)?|paperwork|documentation)\s+(costs?|bills?|fees|time|hours)\b/i, label: "cost/time savings claim" },
  { re: /\b(saves?|saving|gives?)\s+(teachers|staff|parents|families|you)\s+(hours|time|money)\b/i, label: "time/money savings claim" },
  { re: /\bfraction\s+of\s+the\s+(cost|price)\b/i, label: "fraction-of-the-cost claim" },
  { re: /\b(save[sd]?|saving|savings)\b[^.;:!?\n]{0,60}?\$\s?\d/i, label: "quantified savings claim (amount)" },
  { re: /\baverage\s+(savings?\s+|saving\s+)?of\s+\$\s?\d/i, label: "average savings claim" },
  { re: /\b(guaranteed|proven)\s+(savings|roi|return\s+on\s+investment)\b|\broi\s+of\s+\d/i, label: "ROI/savings guarantee" },
]);

/**
 * Provider / model internals. Public copy names the "Aivo Adaptive Learning
 * Engine"; vendor models, serving runtimes and training internals are not
 * public product language (the legal subprocessor register is exempt).
 */
export const PROVIDER_INTERNALS = Object.freeze([
  { re: /\b(OpenAI|ChatGPT|GPT-?[345](\.\d)?[a-z-]*|Anthropic|Claude(\s+(Opus|Sonnet|Haiku|\d))?|Gemini|Bard|Llama[\s-]?\d*|Qwen[\w.-]*|Mistral|Mixtral|DeepSeek|Phi-\d)\b/, label: "model/provider brand name" },
  { re: /\b(vLLM|RunPod|Hugging\s?Face|Bedrock|Vertex\s+AI|Azure\s+OpenAI|Ollama|TensorRT|ONNX)\b/, label: "serving runtime / hosting internals" },
  { re: /\b(Q?LoRA|PEFT|fine-?tun(ed|ing)\s+(on|with)|base\s+model|model\s+weights|checkpoint|quantiz(ed|ation)|AIVO\s+EduCore|EduCore)\b/i, label: "training/model internals" },
]);

/**
 * Coverage-bearing phrases: public copy that asserts coverage along a launch
 * dimension. Each occurrence must be explained by an advertised claim of the
 * launch coverage matrix. `en` marks rules that only make sense in English
 * copy (numbers + nouns); the rest are language-neutral tokens.
 */
export const COVERAGE_TOKENS = Object.freeze([
  { re: /\bK\s?[-–—]\s?12\b/i, dimension: "gradeBand", label: "K-12 grade band" },
  { re: /\bgrades?\s+(K|\d{1,2})\s?([-–—]|to|through)\s?\d{1,2}\b/i, dimension: "gradeBand", label: "grade range", en: true },
  { re: /\b(pre-?k|kindergarten)\s?(to|through|thru|[-–—])\s?(\d{1,2}(st|nd|rd|th)?\s+grade|grade\s+\d{1,2}|\d{1,2}(st|nd|rd|th))\b/i, dimension: "gradeBand", label: "grade range (pre-K/kindergarten to …)", en: true },
  { re: /\b\d{1,2}(st|nd|rd|th)\s+grade\b/i, dimension: "gradeBand", label: "grade level", en: true },
  { re: /\b\d{1,2}\s+(subjects|school\s+subjects)\b/i, dimension: "subject", label: "subject count", en: true },
  { re: /\b\d{1,3}\s+(languages|locales)\b/i, dimension: "language", label: "language count", en: true },
  { re: /\b(Common\s+Core|CCSS|National\s+Curriculum|NERDC|state\s+standards)\b/i, dimension: "curriculum", label: "named curriculum/standards" },
  { re: /\b(works|learn(s|ing)?|available|use\s+it)\s+offline\b|\boffline\s+mode\b/i, dimension: "connectivity", label: "offline capability", en: true },
  { re: /\b(low|non|pre)[-\s](verbal|symbolic)\b/i, dimension: "learningProfile", label: "functioning-level coverage", en: true },
  { re: /\bneuro-?(diverse|divergent|diversity|divergence)\b/i, dimension: "learningProfile", label: "neurodivergent learner coverage", en: true },
  // A condition named as the audience served ("autistic learners", "kids with
  // ADHD") — not a denial that mentions it ("not an autism diagnosis").
  { re: /\b(autistic|dyslexic)\s+(learners?|children|kids|students|child|teens?|people)\b|\b(learners?|children|kids|students|child|teens?|people)\s+with\s+(autism|ADHD|dyslexia|dyscalculia)\b|\b(supports?|supporting|built\s+for|designed\s+for|made\s+for)\s+(autism|ADHD|dyslexia|dyscalculia)\b/i, dimension: "learningProfile", label: "neurodivergent condition coverage", en: true },
]);

/** Where a public line is published: the mobile store listing, or the web (site + Help Center). */
export const SURFACES = Object.freeze(["web", "mobile-store"]);
export function surfaceOf(relPath) {
  const p = String(relPath ?? "").replaceAll("\\", "/");
  return p.startsWith("apps/mobile/store/") || p.startsWith("packages/mobile-store-contract/") ? "mobile-store" : "web";
}

/**
 * The advertised claim (if any) that explains ONE coverage phrase: its own
 * pattern must match a span overlapping the phrase, and it must be registered
 * for the phrase's dimension and the line's surface. A claim pattern elsewhere
 * on the line explains nothing (a registered "K-12" never vouches for an
 * unregistered "neurodiverse" beside it).
 */
export function explainingClaim(text, span, { dimension, surface = "web", claimPatterns = [] }) {
  for (const c of claimPatterns) {
    if (c.dimensions && !c.dimensions.includes(dimension)) continue;
    if (c.surfaces && !c.surfaces.includes(surface)) continue;
    const re = new RegExp(c.re.source, c.re.flags.includes("g") ? c.re.flags : `${c.re.flags}g`);
    for (const m of text.matchAll(re)) {
      if (m[0].length === 0) continue;
      if (m.index < span.end && m.index + m[0].length > span.start) return c.id ?? "claim";
    }
  }
  return null;
}

/**
 * Explicit denials. Narrower than the legacy gate's list on purpose: "without"
 * and "nor" are not denials of a coverage claim ("covers all curricula without
 * setup" is still a claim), and a leading "No." answers the QUESTION, not the
 * sentence that follows it.
 */
export const DENIAL_RE =
  /\b(do(es)?\s+not|don['’]t|doesn['’]t|never|not\s+claim|will\s+not|won['’]t|must\s+not|prohibited|is(n['’]t|\s+not)|are(n['’]t|\s+not)|not\s+an?\b|not\s+a\s+substitute|not\s+yet|no\s+longer|cannot|can['’]t)\b/i;
/** How far back (same clause) a denial may stand from the phrase it negates. */
const DENIAL_WINDOW = 60;

/** Is the match at `index` negated by a denial earlier in the same clause? */
export function deniedAt(text, index) {
  const before = text.slice(Math.max(0, index - DENIAL_WINDOW), index);
  const clause = before.split(/[.;:!?。！？]\s|[—–]\s/).pop();
  return DENIAL_RE.test(clause);
}

/** Every rule match in `text` that no denial negates. */
function undeniedMatches(rules, text) {
  const hits = [];
  for (const rule of rules) {
    const re = new RegExp(rule.re.source, rule.re.flags.includes("g") ? rule.re.flags : `${rule.re.flags}g`);
    for (const m of text.matchAll(re)) {
      if (!deniedAt(text, m.index)) {
        hits.push(rule);
        break;
      }
    }
  }
  return hits;
}

/** Free plan facts from the plan catalog source (packages/billing-entitlements/src/plans.ts). */
export function freePlanFacts(plansSource) {
  const src = String(plansSource ?? "");
  const start = src.search(/\n\s*free:\s*\{/);
  if (start < 0) return null;
  const body = src.slice(start, start + 2500);
  const cents = /amountCents:\s*(\d+)/.exec(body);
  const card = /requiresPaymentMethodForTrial:\s*(true|false)/.exec(body);
  if (!cents || !card) return null;
  return { amountCents: Number(cents[1]), requiresPaymentMethod: card[1] === "true" };
}

/**
 * Free subjects: the named plan ("Aivo Free", "the Free plan") AND a call to
 * action that offers Free ("Start free", "Get started free", "Try Aivo free",
 * "free account") — never a paid-plan "free trial".
 */
const FREE_SUBJECT_RE = /\b(aivo\s+free|free\s+plan|the\s+free\s+tier|on\s+free\b|free\s+subscription|free\s+forever|free\s+(learning\s+)?assessment|free\s+account|(start|get\s+started|try(\s+(it|aivo|aivo\s+learning))?|sign\s+up|join|begin|create\s+(an?\s+)?account)\s+(for\s+)?free\b(?!\s+trial)|free\s+to\s+(start|join|use|try|sign\s+up)\b)/i;
/** A named Free plan stated to cost money ("Free is $9.99", "Free plan: $5/month"). */
const FREE_PRICE_CONTRADICTION_RE = /\b(aivo\s+free|free\s+plan|free\s+tier|free\s+subscription|free\s+account)\b[^.$\n]{0,30}\$\s?(?!0(\.00)?\b)\d+(\.\d{1,2})?/gi;
/** A card requirement ("card required", "requires a credit card", "enter your card"), never "no card required". */
const FREE_CARD_CONTRADICTION_RE = /(?<!\bno\s+((credit|debit|payment)\s+)?)\b((credit|debit|payment)\s+)?card\s+(is\s+)?(required|needed|up\s+front)\b|\brequires?\s+(a\s+|your\s+)?((credit|debit|payment)\s+)?card\b|\b(enter|add|provide)\s+(a\s+|your\s+)?((credit|debit|payment)\s+)?card\b/gi;
/** Free described as time-limited ("Aivo Free for 30 days", "the Free plan expires"). */
/**
 * Free described as time-limited — predicated OF Free: the time limit follows
 * the Free subject inside one clause ("Aivo Free for 30 days", "the Free plan
 * expires"), never a paid-plan trial elsewhere in the sentence ("start free —
 * 14-day trial on paid plans").
 */
const FREE_TRIAL_CONTRADICTION_RE = new RegExp(
  `(${FREE_SUBJECT_RE.source})[^.,;:—–·(!?\\n]{0,40}?\\b(?<limit>(for|during)\\s+(the\\s+)?(first\\s+)?\\d+\\s+(days?|weeks?|months?)|expires?|ends?\\s+after|limited[- ]time|\\d+[- ]day\\s+(access|trial))\\b`,
  "gi",
);
/** Sentences of a line (a Free contradiction must share a sentence with a Free subject). */
const sentencesOf = (text) => text.split(/(?<=[.;!?。！？])\s+/);

/** Does a global contradiction pattern match anywhere in the sentence without a denial negating THAT match? */
function undeniedIn(re, sentence) {
  re.lastIndex = 0;
  for (const m of sentence.matchAll(re)) {
    // A pattern with a named `limit` group is judged at that keyword (the
    // subject precedes it); every other pattern at its own start.
    const at = m.groups?.limit ? m.index + m[0].lastIndexOf(m.groups.limit) : m.index;
    if (!deniedAt(sentence, at)) return true;
  }
  return false;
}

/**
 * Scan ONE public-scope line. Returns [{severity, rule, message}].
 * @param {string} line  the normalized line text
 * @param {object} ctx
 * @param {boolean} ctx.legalDisclosure  the line lives in the legal pages (subprocessor register etc.)
 * @param {boolean} ctx.english          the line is English copy (en catalogue or an English-only source)
 * @param {{re: RegExp, id: string, dimensions?: string[], surfaces?: string[]}[]} ctx.claimPatterns  compiled advertised-claim patterns
 * @param {"web"|"mobile-store"} ctx.surface  where the line is published (surfaceOf)
 * @param {{amountCents:number, requiresPaymentMethod:boolean}|null} ctx.freeFacts
 */
export function scanPublicLine(line, { legalDisclosure = false, english = true, claimPatterns = [], freeFacts = null, surface = "web" } = {}) {
  const out = [];
  const text = String(line ?? "");
  for (const { label } of undeniedMatches(UNIVERSAL_COVERAGE_CLAIMS, text)) out.push({ severity: "P0", rule: "universal-coverage", message: `universal coverage claim (${label}) — the launch covers only what docs/release/launch-coverage-matrix.json qualifies` });
  for (const { label } of undeniedMatches(DIAGNOSTIC_EQUIVALENCE_CLAIMS, text)) out.push({ severity: "P0", rule: "diagnostic-equivalence", message: `diagnostic/autism-test equivalence claim (${label}) — the assessment builds an educational learning profile, never a diagnosis` });
  for (const { label } of undeniedMatches(SAVINGS_CLAIMS, text)) out.push({ severity: "P0", rule: "savings-claim", message: `unsupported savings claim (${label}) — no measurement substantiates it` });
  if (!legalDisclosure) {
    for (const { label } of undeniedMatches(PROVIDER_INTERNALS, text)) out.push({ severity: "P0", rule: "provider-internals", message: `provider/model internals in public copy (${label}) — public language is "Aivo Adaptive Learning Engine"; the subprocessor register on the legal pages is the only provider disclosure` });
  }
  // Free: judged sentence by sentence, each contradiction by its own match
  // (a denial elsewhere in the line never switches the rule off).
  const freeSentences = sentencesOf(text).filter((s) => FREE_SUBJECT_RE.test(s));
  if (freeSentences.length && freeFacts === null) {
    out.push({ severity: "P0", rule: "free-claim", message: "the Free plan's product facts (amountCents / requiresPaymentMethodForTrial) could not be read from the plan catalog — a Free claim cannot be checked against the product" });
  } else if (freeSentences.length) {
    const any = (re) => freeSentences.some((s) => undeniedIn(re, s));
    const affirmsZero = freeSentences.some((s) => /\$\s?0\b|\bno\s+cost\b|\bfree\s+forever\b/i.test(s));
    const affirmsNoCard = freeSentences.some((s) => /\bno\s+((credit|debit|payment)\s+)?card\b/i.test(s));
    if (any(FREE_PRICE_CONTRADICTION_RE) || (freeFacts.amountCents !== 0 && affirmsZero)) out.push({ severity: "P0", rule: "free-claim", message: `Free claim does not match the product (plan catalog amountCents=${freeFacts.amountCents})` });
    if (any(FREE_CARD_CONTRADICTION_RE) || (freeFacts.requiresPaymentMethod && affirmsNoCard)) out.push({ severity: "P0", rule: "free-claim", message: `Free claim contradicts the product's card requirement (requiresPaymentMethodForTrial=${freeFacts.requiresPaymentMethod})` });
    if (any(FREE_TRIAL_CONTRADICTION_RE)) out.push({ severity: "P0", rule: "free-claim", message: "Free is described as time-limited; the product's Free plan has no trial expiration" });
  }
  // Coverage phrases: every occurrence must be explained by a claim of its
  // own dimension and surface whose pattern matches that very phrase.
  for (const tok of COVERAGE_TOKENS) {
    if (tok.en && !english) continue;
    const re = new RegExp(tok.re.source, tok.re.flags.includes("g") ? tok.re.flags : `${tok.re.flags}g`);
    for (const m of text.matchAll(re)) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (explainingClaim(text, span, { dimension: tok.dimension, surface, claimPatterns })) continue;
      out.push({ severity: "P1", rule: "coverage-unregistered", message: `coverage claim "${m[0]}" (${tok.label}) is not registered in docs/release/launch-coverage-matrix.json advertisedClaims for the ${tok.dimension} dimension on the ${surface} surface — advertised coverage must match the matrix` });
      break;
    }
  }
  return out;
}

/** Inline positive/negative samples: the rules must still bite (run by the gate on every invocation). */
export const SELF_TEST_SAMPLES = Object.freeze([
  { line: "Aivo works with all curricula and every state standard.", rules: ["universal-coverage"] },
  { line: "Aligned to every curriculum, for any grade.", rules: ["universal-coverage"] },
  { line: "Funciona con todos los planes de estudio.", english: false, rules: ["universal-coverage"] },
  { line: "Our assessment replaces an autism evaluation.", rules: ["diagnostic-equivalence"] },
  { line: "Screens your child for ADHD in ten minutes.", rules: ["diagnostic-equivalence"] },
  { line: "Save hundreds compared with private tutoring — cheaper than a tutor.", rules: ["savings-claim"] },
  { line: "Saves teachers hours every week.", rules: ["savings-claim"] },
  { line: "Powered by Claude and fine-tuned on Qwen.", rules: ["provider-internals"] },
  { line: "Served by vLLM on RunPod GPUs.", rules: ["provider-internals"] },
  { line: "AIVO Free is $9.99 per month.", rules: ["free-claim"] },
  { line: "AIVO Free requires a credit card.", rules: ["free-claim"] },
  { line: "Adaptive tutoring for K-12 learners.", rules: ["coverage-unregistered"] },
  { line: "Covers 20 subjects in 30 languages.", rules: ["coverage-unregistered"] },
  { line: "Is this an autism, ADHD or learning-disability diagnosis? No.", rules: [] },
  { line: "No. Aivo provides adaptive practice alongside whatever curriculum you lead.", rules: ["universal-coverage"] },
  { line: "Aivo 可以配合任何课程使用。", english: false, rules: ["universal-coverage"] },
  { line: "Aivo does not cover every curriculum; it covers the qualified launch scope.", rules: [] },
  { line: "Aivo is not a substitute for a clinical evaluation, and it never replaces an autism evaluation.", rules: [] },
  { line: "AIVO is designed to be safe for learners of all ages.", rules: [] },
  { line: "It does not diagnose or rule out a condition.", rules: [] },
  { line: "Household savings apply automatically.", rules: [] },
  { line: "save {percent}%", rules: [] },
  { line: "Pick the $0 subscription on the plan screen. No card, no trial expiration.", rules: [] },
  { line: "Model providers are contractually prohibited from training on learner data.", rules: [] },
  { line: "The Aivo Adaptive Learning Engine decides what to teach.", rules: [] },
  { line: "Anthropic, PBC | AI lesson generation and tutor dialogue", legalDisclosure: true, rules: [] },
  { line: "Adaptive tutoring for K-12 learners.", claimPatterns: [/K\s?[-–—]\s?12/iu], rules: [] },
  // Overclaims the first rule set missed (P11 review): each must bite.
  { line: "Families save an average of $1,200 a year.", rules: ["savings-claim"] },
  { line: "Parents save more than $3,000 on tutoring every year.", rules: ["savings-claim"] },
  { line: "Get started free — credit card required", rules: ["free-claim"] },
  { line: "Aivo is a proven alternative to an autism evaluation.", rules: ["diagnostic-equivalence"] },
  { line: "Aivo can tell you whether your child is autistic.", rules: ["diagnostic-equivalence"] },
  { line: "Aivo covers every subject from pre-K to 12th grade.", rules: ["coverage-unregistered", "universal-coverage"] },
  { line: "Supports all learners, whatever their needs.", rules: ["universal-coverage"] },
  { line: "AIVO Free requires a credit card, and it is not a trial.", rules: ["free-claim"] },
  { line: "The Free plan is $9.99 per month and never expires.", rules: ["free-claim"] },
  { line: "Aivo Free for 30 days — don't miss it.", rules: ["free-claim"] },
  { line: "Built for neurodiverse K-12 learners.", claimPatterns: [/K\s?[-–—]\s?12/iu], rules: ["coverage-unregistered"] },
  { line: "Built for neurodiverse K-12 learners.", claimPatterns: [/K\s?[-–—]\s?12/iu, /neuro-?diverse/iu], rules: [] },
  { line: "Adaptive tutoring for K-12", surface: "mobile-store", claimPatterns: [{ re: /K\s?[-–—]\s?12/iu, surfaces: ["web"] }], rules: ["coverage-unregistered"] },
  { line: "Adaptive tutoring for K-12", claimPatterns: [{ re: /K\s?[-–—]\s?12/iu, dimensions: ["subject"] }], rules: ["coverage-unregistered"] },
  // …while the product's true Free copy and denials stay clean.
  { line: "Start free — no credit card required.", rules: [] },
  { line: "Aivo Free never expires and never asks for a card.", rules: [] },
  { line: "Start free. A card is required only when you choose a paid plan.", rules: [] },
  { line: "Start free, then Pro is $9.99 a month.", rules: [] },
]);

/** Returns a list of misclassified samples (empty = the rules still bite). */
export function runSelfTest() {
  const failures = [];
  const facts = { amountCents: 0, requiresPaymentMethod: false };
  for (const s of SELF_TEST_SAMPLES) {
    const found = scanPublicLine(s.line, {
      english: s.english ?? true,
      legalDisclosure: s.legalDisclosure ?? false,
      freeFacts: facts,
      surface: s.surface ?? "web",
      claimPatterns: (s.claimPatterns ?? []).map((c) => (c instanceof RegExp ? { id: "sample", re: c } : { id: "sample", ...c })),
    });
    const rules = [...new Set(found.map((f) => f.rule))].sort();
    const want = [...s.rules].sort();
    if (JSON.stringify(rules) !== JSON.stringify(want)) failures.push(`"${s.line}": expected [${want.join(", ")}], got [${rules.join(", ")}]`);
  }
  return failures;
}
