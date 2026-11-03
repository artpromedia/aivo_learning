export type ChemToken =
  | { type: "element"; symbol: string }
  | { type: "count"; value: number }
  | { type: "coefficient"; value: number }
  | { type: "open" | "close"; value: "(" | ")" }
  | { type: "charge"; magnitude: number; sign: "+" | "-" }
  | { type: "state"; value: "s" | "l" | "g" | "aq" }
  | { type: "separator"; value: "+" }
  | { type: "arrow"; value: "->" | "<=>" | "=" };

export interface FormulaRenderPart {
  text: string;
  kind: "plain" | "sub" | "sup";
}

const STATE_VALUES = new Set(["s", "l", "g", "aq"]);

function readNumber(source: string, start: number): { value: number; end: number } {
  let end = start;
  while (end < source.length && /\d/.test(source[end]!)) end += 1;
  return { value: Number(source.slice(start, end)), end };
}

export function parseChemNotation(source: string): ChemToken[] {
  const tokens: ChemToken[] = [];
  let index = 0;
  let atTermStart = true;

  while (index < source.length) {
    const char = source[index]!;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    const arrow = source.slice(index).match(/^(<=>|->|=)/)?.[0] as "<=>" | "->" | "=" | undefined;
    if (arrow) {
      tokens.push({ type: "arrow", value: arrow });
      index += arrow.length;
      atTermStart = true;
      continue;
    }

    if (char === "+") {
      const previous = tokens.at(-1);
      const isCharge = previous?.type === "count" || previous?.type === "element" || previous?.type === "close" || previous?.type === "state";
      if (isCharge && source.slice(index + 1).trimStart().match(/^(?:$|[=)>])/)) {
        tokens.push({ type: "charge", magnitude: 1, sign: "+" });
      } else {
        tokens.push({ type: "separator", value: "+" });
        atTermStart = true;
      }
      index += 1;
      continue;
    }

    if (char === "-" && tokens.length > 0) {
      tokens.push({ type: "charge", magnitude: 1, sign: "-" });
      index += 1;
      continue;
    }

    if (char === "^") {
      index += 1;
      const number = /^\d+/.exec(source.slice(index));
      const magnitude = number ? Number(number[0]) : 1;
      if (magnitude < 1 || !Number.isSafeInteger(magnitude)) throw new Error("Charge magnitude must be a positive safe integer");
      if (number) index += number[0].length;
      const sign = source[index];
      if (sign !== "+" && sign !== "-") throw new Error(`Expected charge sign at position ${index}`);
      tokens.push({ type: "charge", magnitude, sign });
      index += 1;
      atTermStart = false;
      continue;
    }

    if (char === "(") {
      const state = /^\((aq|s|l|g)\)/i.exec(source.slice(index));
      if (state && STATE_VALUES.has(state[1]!.toLowerCase())) {
        tokens.push({ type: "state", value: state[1]!.toLowerCase() as "aq" | "s" | "l" | "g" });
        index += state[0].length;
      } else {
        tokens.push({ type: "open", value: "(" });
        index += 1;
      }
      atTermStart = false;
      continue;
    }

    if (char === ")") {
      tokens.push({ type: "close", value: ")" });
      index += 1;
      atTermStart = false;
      continue;
    }

    if (/\d/.test(char)) {
      const number = readNumber(source, index);
      tokens.push({ type: atTermStart ? "coefficient" : "count", value: number.value });
      index = number.end;
      atTermStart = false;
      continue;
    }

    if (/[A-Z]/.test(char)) {
      const symbol = /^[A-Z][a-z]?/.exec(source.slice(index))![0];
      tokens.push({ type: "element", symbol });
      index += symbol.length;
      atTermStart = false;
      continue;
    }

    throw new Error(`Unexpected chemistry notation "${char}" at position ${index}`);
  }

  return tokens;
}

export function atomCounts(formula: string): Record<string, number> {
  const tokens = parseChemNotation(formula);
  if (tokens.length === 0) throw new Error("atomCounts expects a non-empty chemical formula");
  if (tokens.some((token) => token.type === "arrow" || token.type === "separator")) {
    throw new Error("atomCounts expects one chemical formula");
  }

  let index = 0;
  let coefficient = 1;
  if (tokens[0]?.type === "coefficient") {
    coefficient = tokens[0].value;
    index += 1;
  }

  const parseGroup = (nested = false): Record<string, number> => {
    const counts: Record<string, number> = {};
    while (index < tokens.length) {
      const token = tokens[index++]!;
      if (token.type === "close") {
        if (!nested) throw new Error("Unexpected closing parenthesis in chemical formula");
        return counts;
      }
      if (token.type === "state" || token.type === "charge") continue;
      if (token.type === "open") {
        const nestedCounts = parseGroup(true);
        const multiplierToken = tokens[index]?.type === "count" ? tokens[index++] : undefined;
        const multiplier = multiplierToken?.type === "count" ? multiplierToken.value : 1;
        for (const [symbol, count] of Object.entries(nestedCounts)) counts[symbol] = (counts[symbol] ?? 0) + count * multiplier;
        continue;
      }
      if (token.type === "element") {
        const next = tokens[index];
        const amount = next?.type === "count" ? (index += 1, next.value) : 1;
        counts[token.symbol] = (counts[token.symbol] ?? 0) + amount;
        continue;
      }
      if (token.type === "coefficient") throw new Error("Unexpected coefficient inside formula");
    }
    if (nested) throw new Error("Unclosed parenthesis in chemical formula");
    return counts;
  };

  const counts = parseGroup();
  if (index !== tokens.length) throw new Error("Unexpected notation in chemical formula");
  return Object.fromEntries(Object.entries(counts).map(([symbol, count]) => [symbol, count * coefficient]));
}

export interface ChemLexicon {
  plus?: string;
  yields?: string;
  reversible?: string;
  minus?: string;
  charge?: (magnitude: number) => string;
  state?: Partial<Record<"s" | "l" | "g" | "aq", string>>;
}

const NUMBER_WORDS: Record<number, string> = {
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
};

export function speakFormula(tokens: readonly ChemToken[], lexicon: ChemLexicon = {}): string {
  const spoken: string[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "element":
        spoken.push(...Array.from(token.symbol));
        break;
      case "count":
      case "coefficient":
        spoken.push(String(token.value));
        break;
      case "open":
        spoken.push("open parenthesis");
        break;
      case "close":
        spoken.push("close parenthesis");
        break;
      case "charge":
        spoken.push(lexicon.charge?.(token.magnitude) ?? `${NUMBER_WORDS[token.magnitude] ?? token.magnitude} ${token.sign === "-" ? lexicon.minus ?? "minus" : "plus"}`);
        break;
      case "state":
        spoken.push(lexicon.state?.[token.value] ?? ({ s: "solid", l: "liquid", g: "gas", aq: "aqueous" }[token.value]));
        break;
      case "separator":
        spoken.push(lexicon.plus ?? "plus");
        break;
      case "arrow":
        spoken.push(token.value === "<=>" ? lexicon.reversible ?? "reversibly yields" : lexicon.yields ?? "yields");
        break;
    }
  }
  return spoken.join(" ");
}

export function formulaRenderParts(tokens: readonly ChemToken[]): FormulaRenderPart[] {
  return tokens.map<FormulaRenderPart>((token) => {
    if (token.type === "count") return { text: String(token.value), kind: "sub" };
    if (token.type === "charge") return { text: `${token.magnitude === 1 ? "" : token.magnitude}${token.sign}`, kind: "sup" };
    if (token.type === "state") return { text: `(${token.value})`, kind: "plain" };
    if (token.type === "coefficient") return { text: `${token.value}`, kind: "plain" };
    if (token.type === "element") return { text: token.symbol, kind: "plain" };
    if (token.type === "open" || token.type === "close") return { text: token.value, kind: "plain" };
    if (token.type === "separator") return { text: token.value, kind: "plain" };
    return { text: token.value, kind: "plain" };
  }).filter((part) => part.kind !== "sub" || part.text !== "1");
}
