/**
 * Placeholders, ICU and markup (K-T2 check `placeholders`).
 *
 * A brace block that opens with an identifier is an ICU argument:
 * `{name}`, `{count, number}`, `{n, plural, one {# duck} other {# ducks}}`,
 * `{who, select, girl {…} other {…}}`. Any other brace is literal text (set
 * notation such as "{1, 2, 3}" is maths, not ICU). Tags are `<b>`, `</b>`
 * and `<br/>`. No content string uses either today; the check guards the
 * day one does.
 */

export interface IcuArgument {
  name: string;
  /** null for a simple `{name}`. */
  type: string | null;
  /** Option keys of plural, selectordinal and select blocks. */
  keys: string[];
}

const ARG_START = /^\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*([,}])/;
const OPTION_TYPES = new Set(["plural", "selectordinal", "select"]);
const STYLE_TYPES = new Set(["number", "date", "time", "duration", "spellout", "ordinal"]);

class IcuSyntaxError extends Error {}

function skipSpace(text: string, at: number): number {
  while (at < text.length && /\s/u.test(text[at])) at += 1;
  return at;
}

/** Parse a message from `at` until an unmatched "}" (inside an option) or the end. */
function parseMessage(text: string, at: number, inside: boolean, out: IcuArgument[]): number {
  while (at < text.length) {
    const ch = text[at];
    if (ch === "}" && inside) return at;
    if (ch === "{") {
      const head = ARG_START.exec(text.slice(at));
      if (head) {
        at = parseArgument(text, at, head, out);
        continue;
      }
    }
    at += 1;
  }
  if (inside) throw new IcuSyntaxError("an option message is not closed");
  return at;
}

function parseArgument(text: string, at: number, head: RegExpExecArray, out: IcuArgument[]): number {
  const name = head[1];
  at += head[0].length;
  if (head[2] === "}") {
    out.push({ name, type: null, keys: [] });
    return at;
  }
  const typeMatch = /^\s*([A-Za-z]+)\s*/.exec(text.slice(at));
  if (!typeMatch) throw new IcuSyntaxError(`argument ${name} has no type`);
  const type = typeMatch[1];
  at += typeMatch[0].length;
  if (STYLE_TYPES.has(type)) {
    // Optional ", style" up to the closing brace.
    const close = text.indexOf("}", at);
    if (close < 0) throw new IcuSyntaxError(`argument ${name} is not closed`);
    out.push({ name, type, keys: [] });
    return close + 1;
  }
  if (!OPTION_TYPES.has(type)) throw new IcuSyntaxError(`argument ${name} has unknown type ${type}`);
  if (text[at] !== ",") throw new IcuSyntaxError(`argument ${name} needs options`);
  at += 1;
  const keys: string[] = [];
  const nested: IcuArgument[] = [];
  for (;;) {
    at = skipSpace(text, at);
    if (text[at] === "}") break;
    const offset = /^offset:\s*\d+\s*/.exec(text.slice(at));
    if (offset) {
      at += offset[0].length;
      continue;
    }
    const key = /^(=\d+|[A-Za-z0-9_]+)\s*\{/.exec(text.slice(at));
    if (!key) throw new IcuSyntaxError(`argument ${name} has a malformed option`);
    keys.push(key[1]);
    at = parseMessage(text, at + key[0].length, true, nested) + 1;
  }
  if (keys.length === 0) throw new IcuSyntaxError(`argument ${name} has no options`);
  out.push({ name, type, keys }, ...nested);
  return at + 1;
}

/** Every ICU argument in `text`, nested ones included, or the syntax error. */
export function icuArguments(text: string): { args: IcuArgument[]; error: string | null } {
  const args: IcuArgument[] = [];
  try {
    parseMessage(text, 0, false, args);
    return { args, error: null };
  } catch (error) {
    if (error instanceof IcuSyntaxError) return { args, error: error.message };
    throw error;
  }
}

const TAG = /<(\/?)([A-Za-z][\w-]*)\b[^<>]*?(\/?)>/gu;

/** Markup tags as `<b>`, `</b>`, `<br/>` tokens. */
export function markupTags(text: string): string[] {
  return [...text.matchAll(TAG)].map((m) => (m[1] ? `</${m[2]}>` : m[3] ? `<${m[2]}/>` : `<${m[2]}>`));
}

function multisetDiff(a: readonly string[], b: readonly string[]): string[] {
  const pool = [...b];
  const out: string[] = [];
  for (const item of a) {
    const at = pool.indexOf(item);
    if (at >= 0) pool.splice(at, 1);
    else out.push(item);
  }
  return out;
}

/** Problems with the draft's ICU arguments and tags compared with the English (empty = intact). */
export function placeholderProblems(english: string, draft: string): string[] {
  const problems: string[] = [];
  const source = icuArguments(english);
  const target = icuArguments(draft);
  if (target.error && source.args.length > 0) problems.push(`ICU does not parse: ${target.error}`);
  const sourceNames = source.args.map((a) => a.name);
  const targetNames = target.args.map((a) => a.name);
  for (const name of multisetDiff(sourceNames, targetNames)) problems.push(`placeholder {${name}} is missing`);
  for (const name of multisetDiff(targetNames, sourceNames)) problems.push(`placeholder {${name}} was added`);
  for (const arg of source.args) {
    const other = target.args.find((a) => a.name === arg.name);
    if (!other) continue;
    if (other.type !== arg.type) problems.push(`{${arg.name}} changed type from ${arg.type ?? "simple"} to ${other.type ?? "simple"}`);
    else if (arg.type === "select" && [...arg.keys].sort().join() !== [...other.keys].sort().join()) {
      problems.push(`{${arg.name}, select} keys changed`);
    } else if ((arg.type === "plural" || arg.type === "selectordinal") && !other.keys.includes("other")) {
      problems.push(`{${arg.name}, ${arg.type}} has no "other" case`);
    }
  }
  const sourceTags = markupTags(english);
  const targetTags = markupTags(draft);
  for (const tag of multisetDiff(sourceTags, targetTags)) problems.push(`tag ${tag} is missing`);
  for (const tag of multisetDiff(targetTags, sourceTags)) problems.push(`tag ${tag} was added`);
  return problems;
}
