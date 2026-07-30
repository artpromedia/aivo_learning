/**
 * ICU-lite message formatting for the mobile i18n shim — PURE (no React
 * Native imports) so the node test suite can exercise it directly.
 *
 * The web catalogs are CLDR-correct ICU: CJK locales carry other-only
 * plurals (`{count, plural, other {…}}`), Arabic carries up to six branches
 * (`zero/one/two/few/many/other`), and `=N` exact matches are legal. The
 * previous regex handled ONLY the exact `one {…} other {…}` shape, so every
 * other legal plural rendered as raw ICU source on device. This formatter:
 *
 *   • parses `{arg, plural, …}` with brace-aware branch extraction (nested
 *     `{…}` inside a branch is preserved and substituted afterwards);
 *   • selects `=N` first, then the locale's CLDR category via
 *     Intl.PluralRules (Hermes ships it; a minimal one/other rule is the
 *     fallback), then `other`, then the first branch;
 *   • replaces `#` inside the chosen branch with the count, then substitutes
 *     the remaining `{var}` tokens.
 */

type Vals = Record<string, string | number>;

/** CLDR category for a count, with a safe fallback when Intl is unavailable. */
function pluralCategory(locale: string, n: number): string {
  try {
    return new Intl.PluralRules(locale).select(n);
  } catch {
    return n === 1 ? "one" : "other";
  }
}

/** Parse `sel {branch} sel {branch} …` (brace-aware). Null on malformed input. */
function parseBranches(body: string): Record<string, string> | null {
  const branches: Record<string, string> = {};
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i++;
    if (i >= body.length) break;
    let sel = "";
    while (i < body.length && body[i] !== "{" && !/\s/.test(body[i])) sel += body[i++];
    while (i < body.length && /\s/.test(body[i])) i++;
    if (!sel || body[i] !== "{") return null;
    let depth = 0;
    const start = ++i;
    for (; i < body.length; i++) {
      if (body[i] === "{") depth++;
      else if (body[i] === "}") {
        if (depth === 0) break;
        depth--;
      }
    }
    if (i >= body.length) return null; // unbalanced
    branches[sel] = body.slice(start, i);
    i++; // past the closing }
  }
  return Object.keys(branches).length > 0 ? branches : null;
}

/** Replace every `{arg, plural, …}` block with its selected branch. */
function formatPlurals(str: string, locale: string, vals: Vals): string {
  let out = "";
  let i = 0;
  while (i < str.length) {
    const open = str.indexOf("{", i);
    if (open === -1) {
      out += str.slice(i);
      break;
    }
    // Find the matching close brace for this block.
    let depth = 0;
    let close = -1;
    for (let j = open + 1; j < str.length; j++) {
      if (str[j] === "{") depth++;
      else if (str[j] === "}") {
        if (depth === 0) {
          close = j;
          break;
        }
        depth--;
      }
    }
    if (close === -1) {
      out += str.slice(i);
      break;
    }
    const block = str.slice(open + 1, close);
    const m = /^(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(block);
    if (!m) {
      // Not a plural block — copy verbatim (plain {var} substitution runs later).
      out += str.slice(i, close + 1);
      i = close + 1;
      continue;
    }
    const [, arg, body] = m;
    const branches = parseBranches(body);
    const raw = vals[arg];
    const n = Number(raw);
    if (!branches || raw === undefined || Number.isNaN(n)) {
      out += str.slice(i, close + 1); // leave unformattable blocks untouched
      i = close + 1;
      continue;
    }
    const branch =
      branches[`=${n}`] ??
      branches[pluralCategory(locale, n)] ??
      branches.other ??
      Object.values(branches)[0];
    out += str.slice(i, open) + branch.replaceAll("#", String(raw));
    i = close + 1;
  }
  return out;
}

/** Replace {var} tokens; full CLDR plural support (see module header). */
export function formatMessage(str: string, locale: string, vals?: Vals): string {
  if (!vals) return str;
  const withPlurals = formatPlurals(str, locale, vals);
  return withPlurals.replace(/\{(\w+)\}/g, (_, k) => (k in vals ? String(vals[k]) : `{${k}}`));
}
