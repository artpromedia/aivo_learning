/**
 * Deterministic, offline-first word prediction for learner typed answers (AT7 / AG5).
 *
 * Works with zero network calls and zero PII: blends a high-frequency school &
 * everyday core vocabulary with optional context tokens from the current prompt
 * or choices, supporting both prefix completion (mid-word) and next-word
 * suggestions (after a trailing space).
 */

export const CORE_WORD_BANK: readonly string[] = [
  "the", "and", "to", "a", "in", "is", "it", "you", "that", "he",
  "was", "for", "on", "are", "with", "as", "I", "his", "they", "be",
  "at", "one", "have", "this", "from", "or", "had", "by", "word", "but",
  "what", "some", "we", "can", "out", "other", "were", "all", "there", "when",
  "up", "use", "your", "how", "said", "an", "each", "she", "which", "do",
  "their", "time", "if", "will", "way", "about", "many", "then", "them", "write",
  "would", "like", "so", "these", "her", "long", "make", "thing", "see", "him",
  "two", "has", "look", "more", "day", "could", "go", "come", "did", "number",
  "sound", "no", "most", "people", "my", "over", "know", "water", "than", "call",
  "first", "who", "may", "down", "side", "been", "now", "find", "because", "think",
  "answer", "equal", "equals", "plus", "minus", "times", "divide", "half", "third",
  "quarter", "fraction", "percent", "sum", "difference", "product", "greater", "less",
  "bigger", "smaller", "same", "different", "next", "before", "after", "first", "last",
  "yes", "help", "please", "stop", "more", "done", "break", "need", "want", "feel",
  "read", "story", "main", "idea", "character", "setting", "problem", "solution",
  "sentence", "paragraph", "evidence", "detail", "explain", "compare", "contrast",
  "cause", "effect", "plant", "animal", "energy", "force", "motion", "matter",
  "solid", "liquid", "gas", "earth", "weather", "climate", "habitat", "system",
  "triangle", "square", "circle", "rectangle", "angle", "area", "perimeter", "volume",
  "hundred", "thousand", "ten", "zero", "three", "four", "five", "six", "seven",
  "eight", "nine", "twenty", "thirty", "forty", "fifty",
];

const LOCALE_WORD_BANKS: Readonly<Record<string, readonly string[]>> = {
  en: CORE_WORD_BANK,
  es: [
    "el", "la", "los", "las", "de", "en", "y", "a", "que", "es", "un", "una",
    "por", "con", "para", "como", "pero", "más", "menos", "igual", "porque",
    "respuesta", "número", "suma", "resta", "fracción", "historia", "idea",
    "principal", "personaje", "problema", "solución", "explicar", "comparar",
    "ayuda", "descanso", "necesito", "quiero", "pienso", "creo", "primero",
    "después", "antes", "mayor", "menor", "grande", "pequeño", "sí", "no",
    "triángulo", "cuadrado", "círculo", "planta", "animal", "energía", "agua",
  ],
  fr: [
    "le", "la", "les", "de", "du", "des", "en", "et", "à", "est", "un", "une",
    "pour", "avec", "dans", "que", "qui", "parce", "mais", "plus", "moins",
    "égal", "réponse", "nombre", "somme", "fraction", "histoire", "idée",
    "principale", "personnage", "problème", "solution", "expliquer", "comparer",
    "aide", "pause", "besoin", "veux", "pense", "premier", "ensuite", "avant",
    "grand", "petit", "oui", "non", "triangle", "carré", "cercle", "plante",
  ],
  de: [
    "der", "die", "das", "und", "in", "ist", "ein", "eine", "zu", "mit", "für",
    "von", "auf", "weil", "aber", "mehr", "weniger", "gleich", "Antwort",
    "Zahl", "Summe", "Bruch", "Geschichte", "Idee", "Figur", "Problem",
    "Lösung", "erklären", "vergleichen", "Hilfe", "Pause", "brauche", "denke",
    "zuerst", "danach", "vorher", "größer", "kleiner", "ja", "nein",
    "Dreieck", "Quadrat", "Kreis", "Pflanze", "Tier", "Energie", "Wasser",
  ],
  pt: [
    "o", "a", "os", "as", "de", "em", "e", "que", "é", "um", "uma", "para",
    "com", "por", "como", "mas", "mais", "menos", "igual", "porque",
    "resposta", "número", "soma", "fração", "história", "ideia", "principal",
    "personagem", "problema", "solução", "explicar", "comparar", "ajuda",
    "pausa", "preciso", "quero", "penso", "primeiro", "depois", "antes",
    "maior", "menor", "sim", "não", "triângulo", "quadrado", "círculo",
  ],
  zh: [
    "我", "觉得", "认为", "因为", "所以", "答案", "数字", "等于", "加上", "减去",
    "分数", "更大", "更小", "相同", "不同", "故事", "主题", "人物", "问题",
    "办法", "解释", "比较", "帮助", "休息", "需要", "首先", "然后", "最后",
    "三角形", "正方形", "圆形", "植物", "动物", "能量", "水",
  ],
  ar: [
    "أنا", "أعتقد", "لأن", "الإجابة", "العدد", "يساوي", "أكبر", "أصغر",
    "مجموع", "كسر", "قصة", "فكرة", "شخصية", "مشكلة", "حل", "شرح", "مقارنة",
    "مساعدة", "استراحة", "أحتاج", "أولاً", "ثم", "بعد", "قبل", "نعم", "لا",
    "مثلث", "مربع", "دائرة", "نبات", "حيوان", "طاقة", "ماء",
  ],
  hi: [
    "मैं", "मेरा", "क्योंकि", "उत्तर", "संख्या", "बराबर", "अधिक", "कम",
    "योग", "भिन्न", "कहानी", "मुख्य", "विचार", "पात्र", "समस्या", "समाधान",
    "समझाना", "तुलना", "मदद", "विराम", "चाहिए", "पहले", "फिर", "बाद",
    "हाँ", "नहीं", "त्रिभुज", "वर्ग", "वृत्त", "पौधा", "जानवर", "ऊर्जा",
  ],
  ja: [
    "わたし", "答え", "数字", "同じ", "大きい", "小さい", "たす", "ひく",
    "分数", "物語", "考え", "理由", "問題", "解決", "説明", "比べる",
    "助けて", "休憩", "必要", "最初に", "次に", "最後に", "はい", "いいえ",
    "三角形", "正方形", "円", "植物", "動物", "水",
  ],
  ko: [
    "나는", "생각해요", "왜냐하면", "정답", "숫자", "같다", "크다", "작다",
    "더하기", "빼기", "분수", "이야기", "중심", "생각", "문제", "해결",
    "설명", "비교", "도움", "휴식", "필요해요", "먼저", "다음", "마지막",
    "네", "아니요", "삼각형", "사각형", "원", "식물", "동물", "물",
  ],
};

const LOCALE_STARTERS: Readonly<Record<string, readonly string[]>> = {
  en: ["I", "The", "Because", "Yes", "Help"],
  es: ["Yo", "La", "Porque", "Sí", "Ayuda"],
  fr: ["Je", "Le", "Parce", "Oui", "Aide"],
  de: ["Ich", "Die", "Weil", "Ja", "Hilfe"],
  pt: ["Eu", "A", "Porque", "Sim", "Ajuda"],
  zh: ["我", "因为", "答案", "需要", "帮助"],
  ar: ["أنا", "لأن", "الإجابة", "نعم", "مساعدة"],
  hi: ["मैं", "क्योंकि", "उत्तर", "हाँ", "मदद"],
  ja: ["わたし", "答え", "理由", "はい", "助けて"],
  ko: ["나는", "왜냐하면", "정답", "네", "도움"],
};

const NEXT_WORD_FOLLOWUPS: Readonly<Record<string, readonly string[]>> = {
  i: ["think", "know", "need", "want", "see", "can"],
  the: ["answer", "sum", "number", "main", "first", "same"],
  it: ["is", "was", "has", "can", "equals", "means"],
  because: ["the", "it", "they", "there", "I", "we"],
  is: ["the", "equal", "bigger", "smaller", "more", "less"],
  are: ["the", "equal", "more", "different", "same"],
  we: ["can", "need", "have", "add", "find", "see"],
  they: ["are", "have", "can", "were", "make"],
  my: ["answer", "idea", "plan", "work"],
  to: ["find", "make", "add", "show", "explain"],
  can: ["add", "use", "find", "see", "make"],
  need: ["help", "a", "more", "to"],
  yo: ["pienso", "creo", "necesito", "quiero"],
  porque: ["el", "la", "es", "son", "tiene"],
  je: ["pense", "veux", "peux", "vois"],
  ich: ["denke", "brauche", "sehe", "kann"],
  eu: ["penso", "preciso", "quero", "vejo"],
};

function normalizeLocaleKey(locale?: string | null): string {
  if (!locale) return "en";
  const base = locale.trim().toLowerCase().split(/[-_]/)[0] ?? "en";
  return base in LOCALE_WORD_BANKS ? base : "en";
}

export interface WordPredictionOptions {
  /** Extra words from the active step prompt / choices to prioritize. */
  contextText?: string | null;
  /** BCP-47 locale (e.g. "es", "fr", "ar") for choosing the localized word bank. */
  locale?: string | null;
  /** Maximum suggestions to return (default 5). */
  limit?: number;
}

function extractContextWords(contextText: string | null | undefined): string[] {
  if (!contextText) return [];
  const raw = contextText.match(/[\p{L}\p{N}'-]+/gu) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of raw) {
    const clean = token.trim();
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(lower);
  }
  return out;
}

/**
 * Predict up to `limit` completion or next-word suggestions for `input`.
 */
export function predictWords(
  input: string,
  options: WordPredictionOptions = {},
): string[] {
  const limit = Math.max(1, Math.min(8, options.limit ?? 5));
  const loc = normalizeLocaleKey(options.locale);
  const bank = LOCALE_WORD_BANKS[loc] ?? CORE_WORD_BANK;
  const starters = LOCALE_STARTERS[loc] ?? LOCALE_STARTERS.en;
  const contextWords = extractContextWords(options.contextText);
  const trailingSpace = /\s$/.test(input);
  const trimmed = input.trim();

  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(clean);
  };

  if (!trimmed) {
    for (const w of contextWords) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of starters) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    return candidates;
  }

  const tokens = trimmed.split(/\s+/);
  const lastToken = tokens[tokens.length - 1] ?? "";
  const lastLower = lastToken.toLowerCase();

  if (trailingSpace) {
    const followups = NEXT_WORD_FOLLOWUPS[lastLower] ?? [];
    for (const w of followups) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of contextWords) {
      if (w !== lastLower) push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of bank) {
      if (w.toLowerCase() !== lastLower) push(w);
      if (candidates.length >= limit) return candidates;
    }
    return candidates;
  }

  // Prefix completion: prioritize context words first, then localized core vocabulary.
  const matchPrefix = (word: string) => {
    const lower = word.toLowerCase();
    return lower.startsWith(lastLower) && lower !== lastLower;
  };

  for (const w of contextWords) {
    if (matchPrefix(w)) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
  }
  for (const w of bank) {
    if (matchPrefix(w)) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
  }

  return candidates;
}

/**
 * Apply a chosen prediction word to `input`, replacing an in-progress prefix
 * or appending after a trailing space, and adding a trailing space so the
 * learner can keep composing smoothly.
 */
export function applyWordPrediction(input: string, suggestion: string): string {
  const clean = suggestion.trim();
  if (!clean) return input;
  if (!input || /\s$/.test(input)) {
    return `${input}${clean} `;
  }
  const idx = input.search(/\S+$/);
  const prefix = idx >= 0 ? input.slice(0, idx) : "";
  const replaced = idx >= 0 ? input.slice(idx) : input;
  const keepCapital = /^[A-Z]/.test(replaced) && clean !== "I";
  const word = keepCapital ? clean[0]!.toUpperCase() + clean.slice(1) : clean;
  return `${prefix}${word} `;
}
