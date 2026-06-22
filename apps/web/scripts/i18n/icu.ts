import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

/**
 * ICU MessageFormat token preservation.
 *
 * next-intl renders these catalogs with ICU MessageFormat, so a translation that drops
 * `{name}` or mangles a `{count, plural, …}` block is a *runtime* break, not a typo. We
 * parse both the source and the candidate with the same parser next-intl uses and require
 * an identical set of referenced tokens (argument names + tag names). Because the merge is
 * additive and English is always the fallback, a rejected key simply renders in English —
 * so this check can be strict with zero blast radius.
 */

/** Every ICU argument + tag name referenced in a message, recursively. */
export function extractIcuTokens(message: string): Set<string> {
  const tokens = new Set<string>();
  let ast: MessageFormatElement[];
  try {
    ast = parse(message);
  } catch {
    return tokens; // caller treats unparseable candidates as invalid via checkIcu()
  }
  walk(ast, tokens);
  return tokens;
}

function walk(nodes: MessageFormatElement[], out: Set<string>): void {
  for (const node of nodes) {
    switch (node.type) {
      case TYPE.argument:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
        out.add(node.value);
        break;
      case TYPE.select:
      case TYPE.plural:
        out.add(node.value);
        for (const option of Object.values(node.options)) walk(option.value, out);
        break;
      case TYPE.tag:
        out.add(`<${node.value}>`);
        walk(node.children, out);
        break;
      default:
        break; // literal, pound (#) — no referenced token
    }
  }
}

export type IcuCheck = { ok: boolean; missing: string[]; extra: string[]; invalid: boolean };

/** Compare ICU tokens between a source string and a candidate translation. */
export function checkIcu(source: string, candidate: string): IcuCheck {
  // A candidate that doesn't parse would throw when next-intl formats it.
  try {
    parse(candidate);
  } catch {
    return { ok: false, missing: [], extra: [], invalid: true };
  }
  const src = extractIcuTokens(source);
  const dst = extractIcuTokens(candidate);
  const missing = [...src].filter((t) => !dst.has(t));
  const extra = [...dst].filter((t) => !src.has(t));
  return { ok: missing.length === 0 && extra.length === 0, missing, extra, invalid: false };
}
