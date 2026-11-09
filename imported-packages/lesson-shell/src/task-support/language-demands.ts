/**
 * Task-language analysis that never rewrites the task.
 *
 * Two pure tools over the ORIGINAL text:
 *
 *   - `detectLanguageDemands`: anchors (character offsets into the original)
 *     for the relation words a learner must process — comparison, time,
 *     condition, cause, negation, space, quantity, constraint. Subject
 *     adapters use them to offer "what is it asking?" support that points
 *     at the real words; the text itself is never replaced, so code, a
 *     historical claim, a scientific fact or a musical direction is never
 *     altered by language support.
 *   - `checkMeaningPreservation`: whether a simplified/re-presented variant
 *     keeps the quantities, units, negation, comparisons (with who is
 *     compared to whom), time order, conditions and named referents of the
 *     original. A variant that fails is not served; it goes to review.
 *
 * Lexicons exist for English and Spanish only (the reviewed scope). Any
 * other language returns `supported: false` — callers must surface that as
 * an explicit unavailable state, never fall back to English rules.
 */
import type { LanguageDemand } from "./vocabulary.js";

interface Lexicon {
  comparative: string[];
  temporal: string[];
  condition: string[];
  causal: string[];
  negation: string[];
  spatial: string[];
  constraint: string[];
  quantity: string[];
  units: string[];
  numberWords: Record<string, number>;
  than: string[];
  /** Canonical form for meaning-equivalent comparison words. */
  comparisonCanon: Record<string, string>;
}

const EN: Lexicon = {
  comparative: ["more", "fewer", "less", "greater", "smaller", "larger", "bigger", "taller", "shorter", "longer", "most", "least", "than", "times", "twice", "half"],
  temporal: ["before", "after", "then", "first", "next", "last", "later", "earlier", "until", "since", "while", "when", "yesterday", "tomorrow", "today", "ago", "during", "finally"],
  condition: ["if", "unless", "only", "otherwise", "else", "each", "every", "per"],
  causal: ["because", "so", "therefore", "since", "causes", "caused", "result", "due", "why"],
  negation: ["not", "no", "never", "none", "nobody", "nothing", "without", "neither", "nor"],
  spatial: ["north", "south", "east", "west", "left", "right", "above", "below", "between", "near", "far", "closer", "farther", "next", "behind", "across"],
  constraint: ["must", "at least", "at most", "no more than", "no less than", "only", "exactly", "cannot", "limit"],
  quantity: ["altogether", "in all", "total", "each", "left", "remain", "remaining", "difference", "sum", "product", "share", "equally"],
  units: ["cm", "m", "km", "mm", "kg", "g", "l", "ml", "inch", "inches", "foot", "feet", "mile", "miles", "minute", "minutes", "hour", "hours", "second", "seconds", "day", "days", "dollar", "dollars", "cent", "cents", "meter", "meters", "liter", "liters", "gram", "grams", "pound", "pounds", "cup", "cups"],
  numberWords: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, half: 0.5, twice: 2, double: 2 },
  than: ["than"],
  comparisonCanon: { fewer: "less", less: "less", smaller: "less", shorter: "less", more: "more", greater: "more", larger: "more", bigger: "more", taller: "more", longer: "more" },
};

const ES: Lexicon = {
  // "que" is the comparison marker but also the commonest relative pronoun,
  // so it anchors comparison frames (`than`) and is not anchored on its own.
  comparative: ["más", "menos", "mayor", "menor", "veces", "doble", "mitad"],
  temporal: ["antes", "después", "luego", "primero", "último", "hasta", "desde", "mientras", "cuando", "ayer", "mañana", "hoy", "hace", "finalmente"],
  condition: ["si", "solo", "sólo", "cada", "por"],
  causal: ["porque", "por eso", "entonces", "causa", "así que"],
  negation: ["no", "nunca", "ninguno", "ninguna", "nadie", "nada", "sin", "ni", "tampoco"],
  spatial: ["norte", "sur", "este", "oeste", "izquierda", "derecha", "encima", "debajo", "entre", "cerca", "lejos", "detrás", "al lado"],
  constraint: ["debe", "por lo menos", "como máximo", "exactamente", "no más de"],
  quantity: ["en total", "cada", "quedan", "sobran", "diferencia", "suma", "reparte"],
  units: ["cm", "m", "km", "kg", "g", "l", "ml", "minuto", "minutos", "hora", "horas", "día", "días", "peso", "pesos", "metro", "metros", "litro", "litros"],
  numberWords: { cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30, cien: 100 },
  than: ["que"],
  comparisonCanon: { más: "more", mayor: "more", menos: "less", menor: "less" },
};

function lexiconFor(language: string): Lexicon | null {
  const base = language.toLowerCase().split("-")[0];
  if (base === "en") return EN;
  if (base === "es") return ES;
  return null;
}

export interface LanguageDemandAnchor {
  demand: LanguageDemand;
  /** Offsets into the ORIGINAL text; `text` is the exact original substring. */
  start: number;
  end: number;
  text: string;
}

export interface LanguageDemandAnalysis {
  supported: boolean;
  demands: LanguageDemand[];
  anchors: LanguageDemandAnchor[];
}

const CATEGORY_DEMAND: Array<[keyof Lexicon, LanguageDemand]> = [
  ["comparative", "comparative"],
  ["temporal", "temporal"],
  ["condition", "condition"],
  ["causal", "causal"],
  ["negation", "negation"],
  ["spatial", "spatial"],
  ["constraint", "constraint"],
  ["quantity", "quantity"],
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Anchor the relation language in `text` without changing a character of it. */
export function detectLanguageDemands(text: string, language: string): LanguageDemandAnalysis {
  const lex = lexiconFor(language);
  if (!lex) return { supported: false, demands: [], anchors: [] };
  const anchors: LanguageDemandAnchor[] = [];
  for (const [category, demand] of CATEGORY_DEMAND) {
    for (const word of lex[category] as string[]) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, "giu");
      for (const m of text.matchAll(re)) {
        anchors.push({ demand, start: m.index!, end: m.index! + m[0].length, text: m[0] });
      }
    }
  }
  const sentences = text.split(/[.!?]+\s/).filter((s) => s.trim().length > 0);
  const demands = new Set<LanguageDemand>(anchors.map((a) => a.demand));
  if (sentences.length >= 3) demands.add("multi_step");
  anchors.sort((a, b) => a.start - b.start || a.end - b.end);
  return { supported: true, demands: [...demands].sort(), anchors };
}

/* ------------------------- Meaning preservation ------------------------- */

export type MeaningIssueKind = "number" | "unit" | "negation" | "comparison" | "temporal" | "condition" | "referent";

export interface MeaningPreservationResult {
  supported: boolean;
  preserved: boolean;
  issues: Array<{ kind: MeaningIssueKind; original: string[]; variant: string[] }>;
}

function words(text: string): string[] {
  return text
    .normalize("NFC")
    .split(/[^\p{L}\p{N}.'$-]+/u)
    .map((w) => w.replace(/^[.'-]+|[.'-]+$/g, ""))
    .filter(Boolean);
}

function multiset(items: string[]): string {
  return [...items].sort().join("|");
}

function numbersIn(text: string, lex: Lexicon): string[] {
  const out: string[] = [];
  for (const w of words(text)) {
    const lower = w.toLowerCase();
    const n = /^\$?(\d+(?:[.,]\d+)?)$/.exec(lower);
    if (n) out.push(String(Number(n[1].replace(",", "."))));
    else if (lower in lex.numberWords) out.push(String(lex.numberWords[lower]));
  }
  return out;
}

function lexHits(text: string, list: string[], canon?: Record<string, string>): string[] {
  const lowered = ` ${words(text).map((w) => w.toLowerCase()).join(" ")} `;
  const out: string[] = [];
  for (const entry of list) {
    const re = new RegExp(` ${escapeRegExp(entry)} `, "g");
    const count = (lowered.match(re) ?? []).length;
    for (let i = 0; i < count; i++) out.push(canon?.[entry] ?? entry);
  }
  return out;
}

function namesIn(text: string): string[] {
  // Capitalised words that are not sentence-initial are treated as named referents.
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const ws = words(sentence);
    ws.forEach((w, i) => {
      if (i > 0 && /^\p{Lu}\p{Ll}+$/u.test(w)) out.push(w);
    });
    if (ws[0] && /^\p{Lu}\p{Ll}+$/u.test(ws[0]) && text.split(ws[0]).length > 2) out.push(ws[0]);
  }
  return [...new Set(out)];
}

/** (subject, comparison, object) frames: who is compared to whom, per sentence. */
function comparisonFrames(text: string, lex: Lexicon): string[] {
  const frames: string[] = [];
  const nameSet = new Set(namesIn(text).concat(words(text).filter((w) => /^\p{Lu}\p{Ll}+$/u.test(w))));
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const ws = words(sentence);
    ws.forEach((w, i) => {
      const canon = lex.comparisonCanon[w.toLowerCase()];
      if (!canon) return;
      const thanAt = ws.findIndex((x, j) => j > i && lex.than.includes(x.toLowerCase()));
      if (thanAt < 0) return;
      const subject = [...ws.slice(0, i)].reverse().find((x) => nameSet.has(x)) ?? "?";
      const object = ws.slice(thanAt + 1).find((x) => nameSet.has(x)) ?? "?";
      frames.push(`${subject}:${canon}:${object}`);
    });
  }
  return frames;
}

/**
 * Compare a variant against the original. Deterministic and conservative:
 * any change to a salient element is an issue; the variant then needs
 * human review instead of being served.
 */
export function checkMeaningPreservation(original: string, variant: string, language: string): MeaningPreservationResult {
  const lex = lexiconFor(language);
  if (!lex) return { supported: false, preserved: false, issues: [] };
  const issues: MeaningPreservationResult["issues"] = [];
  const compare = (kind: MeaningIssueKind, a: string[], b: string[]) => {
    if (multiset(a) !== multiset(b)) issues.push({ kind, original: [...a].sort(), variant: [...b].sort() });
  };
  compare("number", numbersIn(original, lex), numbersIn(variant, lex));
  compare("unit", lexHits(original, lex.units), lexHits(variant, lex.units));
  compare("negation", lexHits(original, lex.negation), lexHits(variant, lex.negation));
  compare(
    "comparison",
    lexHits(original, Object.keys(lex.comparisonCanon), lex.comparisonCanon).concat(comparisonFrames(original, lex)),
    lexHits(variant, Object.keys(lex.comparisonCanon), lex.comparisonCanon).concat(comparisonFrames(variant, lex)),
  );
  compare("temporal", lexHits(original, lex.temporal), lexHits(variant, lex.temporal));
  compare("condition", lexHits(original, lex.condition), lexHits(variant, lex.condition));
  compare("referent", namesIn(original), namesIn(variant));
  return { supported: true, preserved: issues.length === 0, issues };
}
