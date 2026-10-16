/**
 * ICU MessageFormat for the mobile i18n shim — PURE (no React Native imports)
 * so the node test suite can exercise it directly.
 *
 * This is a real recursive-descent parser over the ICU grammar the shared web
 * catalogs (apps/web/messages/*.json) actually carry, not a regex pass:
 *
 *   • `{arg}` simple interpolation;
 *   • `{arg, plural, offset:N =0 {…} one {…} other {…}}`, CLDR categories via
 *     Intl.PluralRules, `#` replaced by the (offset-adjusted) formatted count;
 *   • `{arg, selectordinal, …}` via Intl.PluralRules type "ordinal";
 *   • `{arg, select, key {…} other {…}}`;
 *   • `{arg, number}` / `{arg, number, integer|percent}` via Intl.NumberFormat;
 *   • `{arg, date|time}` / `{…, short|medium|long|full}` via Intl.DateTimeFormat;
 *   • ICU apostrophe escaping (`''` → `'`, `'{'` → literal `{`);
 *   • FULL nesting — a branch body is itself a message, so a plural inside a
 *     plural inside a select resolves recursively.
 *
 * ── Why this throws ──────────────────────────────────────────────────────────
 * The predecessor returned the ORIGINAL SOURCE when it could not format: a
 * missing argument left `{name}` on screen, an unrecognised `{total, number}`
 * was copied through verbatim, and a nested plural kept its inner ICU block.
 * Template syntax in a label is exactly the defect this module exists to
 * prevent, so an unresolvable message is now an ERROR, not a silent
 * passthrough: `formatMessage` raises `MessageFormatError` and the caller
 * (see `i18n.tsx`) enters a deliberate, localized recovery state.
 *
 * Callers that must not throw use `tryFormatMessage`, which returns a tagged
 * result instead. Neither entry point ever returns partially-resolved text:
 * it is a complete, correct message or an explicit failure.
 */

/** Values a message may interpolate. `null`/`undefined` count as ABSENT. */
export type MessageValue = string | number | boolean | Date | null | undefined;
export type Vals = Record<string, MessageValue>;

export type MessageFormatFailure =
  /** A placeholder named an argument the caller did not supply. */
  | "missing-argument"
  /** The argument was supplied but cannot be used as the placeholder requires. */
  | "invalid-argument"
  /** The message source is not valid ICU (unbalanced braces, empty options…). */
  | "malformed-message";

/** Raised when a message cannot be resolved to complete, correct text. */
export class MessageFormatError extends Error {
  readonly reason: MessageFormatFailure;
  /** The offending argument name, when the failure is about one. */
  readonly argName?: string;

  constructor(reason: MessageFormatFailure, detail: string, argName?: string) {
    super(`${reason}: ${detail}`);
    this.name = "MessageFormatError";
    this.reason = reason;
    this.argName = argName;
  }
}

/* --------------------------------- the AST -------------------------------- */

type Node =
  | { kind: "text"; value: string }
  | { kind: "arg"; name: string }
  | { kind: "number"; name: string; style?: string }
  | { kind: "datetime"; name: string; type: "date" | "time"; style?: string }
  | { kind: "select"; name: string; options: Record<string, Node[]> }
  | {
      kind: "plural";
      name: string;
      ordinal: boolean;
      offset: number;
      options: Record<string, Node[]>;
    }
  /** `#` inside a plural branch. */
  | { kind: "pound" };

/* --------------------------------- parsing -------------------------------- */

/**
 * A real ICU argument name — a plain identifier, which is what every message
 * in the catalogs uses. Anything else inside braces is authored content
 * (set-builder notation, a code sample, an object literal in a programming
 * lesson) and is emitted verbatim rather than treated as a broken placeholder.
 */
const ARG_NAME = /^[A-Za-z_$][\w$]*$/;

class Parser {
  private i = 0;
  // Declared explicitly rather than as a constructor parameter property: the
  // mobile suite runs under node's strip-only TypeScript mode, which cannot
  // synthesize the assignment a parameter property implies.
  private readonly src: string;

  constructor(src: string) {
    this.src = src;
  }

  /** Parse a whole message. `stopAtBrace` is true inside an option body. */
  parse(stopAtBrace = false): Node[] {
    const nodes: Node[] = [];
    let text = "";
    const flush = () => {
      if (text) {
        nodes.push({ kind: "text", value: text });
        text = "";
      }
    };

    while (this.i < this.src.length) {
      const ch = this.src[this.i];

      if (ch === "}") {
        if (stopAtBrace) break;
        // A stray `}` at top level is literal text, not a syntax error: the
        // catalogs carry prose, and refusing to render a whole screen over one
        // closing brace in authored copy would be the worse failure.
        text += ch;
        this.i++;
        continue;
      }

      if (ch === "'") {
        // ICU apostrophe escaping. `''` is a literal apostrophe. A `'` that
        // introduces a syntax character opens a quoted literal that runs to the
        // next `'`. Any other `'` is just an apostrophe (French/Italian copy).
        const next = this.src[this.i + 1];
        if (next === "'") {
          text += "'";
          this.i += 2;
          continue;
        }
        if (next === "{" || next === "}" || next === "#" || next === "|") {
          const end = this.src.indexOf("'", this.i + 2);
          if (end === -1) {
            text += this.src.slice(this.i + 1);
            this.i = this.src.length;
          } else {
            text += this.src.slice(this.i + 1, end);
            this.i = end + 1;
          }
          continue;
        }
        text += ch;
        this.i++;
        continue;
      }

      if (ch === "#" && stopAtBrace) {
        flush();
        nodes.push({ kind: "pound" });
        this.i++;
        continue;
      }

      if (ch === "{") {
        const start = this.i;
        const arg = this.tryParseArgument();
        if (arg) {
          flush();
          nodes.push(arg);
          continue;
        }
        // Not a placeholder at all: authored maths or code. Keep the brace as
        // the character it is — a global "strip braces" rule would damage the
        // very content this formatter exists to render faithfully.
        this.i = start + 1;
        text += ch;
        continue;
      }

      text += ch;
      this.i++;
    }

    flush();
    return nodes;
  }

  private fail(detail: string): never {
    throw new MessageFormatError("malformed-message", `${detail} (at offset ${this.i})`);
  }

  private skipSpace(): void {
    while (this.i < this.src.length && /\s/.test(this.src[this.i])) this.i++;
  }

  private readUntil(stop: string): string {
    let out = "";
    while (this.i < this.src.length && !stop.includes(this.src[this.i])) out += this.src[this.i++];
    return out;
  }

  /**
   * Parse one argument at `{`, or return null when the braces do not open a
   * placeholder. A MALFORMED placeholder (a real argument name followed by
   * broken syntax) still throws — that is a catalog defect, not prose.
   */
  private tryParseArgument(): Node | null {
    const start = this.i;
    let name = "";
    {
      let j = this.i + 1;
      while (j < this.src.length && /\s/.test(this.src[j])) j++;
      while (j < this.src.length && !",}".includes(this.src[j])) name += this.src[j++];
      name = name.trim();
    }
    if (!ARG_NAME.test(name)) return null;
    this.i = start;
    return this.parseArgument();
  }

  /** At `{` — parse one argument through its closing `}`. */
  private parseArgument(): Node {
    this.i++; // past `{`
    this.skipSpace();
    const name = this.readUntil(",}").trim();
    if (!name || !ARG_NAME.test(name)) this.fail(`invalid argument name "${name}"`);

    this.skipSpace();
    if (this.src[this.i] === "}") {
      this.i++;
      return { kind: "arg", name };
    }
    if (this.src[this.i] !== ",") this.fail(`expected "," or "}" after argument "${name}"`);
    this.i++; // past `,`
    this.skipSpace();

    const type = this.readUntil(",}").trim();
    this.skipSpace();

    if (type === "plural" || type === "selectordinal" || type === "select") {
      if (this.src[this.i] !== ",") this.fail(`"${type}" needs options`);
      this.i++; // past `,`
      const isSelect = type === "select";
      let offset = 0;
      if (!isSelect) {
        this.skipSpace();
        if (this.src.startsWith("offset:", this.i)) {
          this.i += "offset:".length;
          const raw = this.readUntil(" \t\n\r{").trim();
          const n = Number(raw);
          if (!Number.isFinite(n)) this.fail(`invalid plural offset "${raw}"`);
          offset = n;
        }
      }
      const options = this.parseOptions();
      if (Object.keys(options).length === 0) this.fail(`"${type}" has no options`);
      if (this.src[this.i] !== "}") this.fail(`unclosed "${type}" for "${name}"`);
      this.i++;
      return isSelect
        ? { kind: "select", name, options }
        : { kind: "plural", name, ordinal: type === "selectordinal", offset, options };
    }

    // number / date / time, with an optional style argument.
    let style: string | undefined;
    if (this.src[this.i] === ",") {
      this.i++;
      style = this.readUntil("}").trim() || undefined;
    }
    if (this.src[this.i] !== "}") this.fail(`unclosed "{${name}, ${type}"`);
    this.i++;

    if (type === "number") return { kind: "number", name, style };
    if (type === "date" || type === "time") return { kind: "datetime", name, type, style };
    this.fail(`unsupported argument type "${type}" for "${name}"`);
  }

  /** Parse `selector {body} selector {body} …` up to the enclosing `}`. */
  private parseOptions(): Record<string, Node[]> {
    const options: Record<string, Node[]> = {};
    for (;;) {
      this.skipSpace();
      if (this.i >= this.src.length || this.src[this.i] === "}") break;
      const selector = this.readUntil(" \t\n\r{").trim();
      if (!selector) this.fail("expected an option selector");
      this.skipSpace();
      if (this.src[this.i] !== "{") this.fail(`option "${selector}" has no body`);
      this.i++; // past `{`
      options[selector] = this.parse(true);
      if (this.src[this.i] !== "}") this.fail(`unclosed body for option "${selector}"`);
      this.i++; // past `}`
    }
    return options;
  }
}

/** Parsed messages are reused across renders — catalogs are static per build. */
const AST_CACHE = new Map<string, Node[]>();
const AST_CACHE_LIMIT = 2000;

function parse(message: string): Node[] {
  const hit = AST_CACHE.get(message);
  if (hit) return hit;
  const ast = new Parser(message).parse();
  if (AST_CACHE.size >= AST_CACHE_LIMIT) AST_CACHE.clear();
  AST_CACHE.set(message, ast);
  return ast;
}

/* -------------------------------- formatting ------------------------------- */

function requireValue(vals: Vals, name: string): NonNullable<MessageValue> {
  if (!(name in vals)) {
    throw new MessageFormatError("missing-argument", `message needs "${name}"`, name);
  }
  const v = vals[name];
  if (v === null || v === undefined) {
    throw new MessageFormatError("missing-argument", `"${name}" was null/undefined`, name);
  }
  return v;
}

function requireNumber(vals: Vals, name: string): number {
  const raw = requireValue(vals, name);
  const n = typeof raw === "number" ? raw : Number(raw);
  if (typeof raw === "boolean" || !Number.isFinite(n)) {
    throw new MessageFormatError("invalid-argument", `"${name}" is not a number`, name);
  }
  return n;
}

const NUMBER_STYLES: Record<string, Intl.NumberFormatOptions> = {
  integer: { maximumFractionDigits: 0 },
  percent: { style: "percent" },
};

function formatNumber(locale: string, n: number, style?: string): string {
  const opts = style ? NUMBER_STYLES[style] : undefined;
  try {
    return new Intl.NumberFormat(locale, opts).format(n);
  } catch {
    // Hermes without full ICU data for this locale — the digits are still
    // truthful, which is what the label needs.
    return String(n);
  }
}

const DATE_STYLES: Record<string, Intl.DateTimeFormatOptions> = {
  short: { year: "numeric", month: "numeric", day: "numeric" },
  medium: { year: "numeric", month: "short", day: "numeric" },
  long: { year: "numeric", month: "long", day: "numeric" },
  full: { weekday: "long", year: "numeric", month: "long", day: "numeric" },
};
const TIME_STYLES: Record<string, Intl.DateTimeFormatOptions> = {
  short: { hour: "numeric", minute: "numeric" },
  medium: { hour: "numeric", minute: "numeric", second: "numeric" },
  long: { hour: "numeric", minute: "numeric", second: "numeric", timeZoneName: "short" },
  full: { hour: "numeric", minute: "numeric", second: "numeric", timeZoneName: "long" },
};

function formatDateTime(
  locale: string,
  value: NonNullable<MessageValue>,
  type: "date" | "time",
  style: string | undefined,
  name: string,
): string {
  const date =
    value instanceof Date ? value : new Date(typeof value === "number" ? value : String(value));
  if (Number.isNaN(date.getTime())) {
    throw new MessageFormatError("invalid-argument", `"${name}" is not a date`, name);
  }
  const table = type === "date" ? DATE_STYLES : TIME_STYLES;
  const opts = table[style ?? "medium"] ?? table.medium;
  try {
    return new Intl.DateTimeFormat(locale, opts).format(date);
  } catch {
    return date.toISOString();
  }
}

function pluralCategory(locale: string, n: number, ordinal: boolean): string {
  try {
    return new Intl.PluralRules(locale, { type: ordinal ? "ordinal" : "cardinal" }).select(n);
  } catch {
    // Minimal English-shaped fallback when Intl.PluralRules is unavailable.
    return n === 1 ? "one" : "other";
  }
}

function render(nodes: Node[], locale: string, vals: Vals, pound: string | null): string {
  let out = "";
  for (const node of nodes) {
    switch (node.kind) {
      case "text":
        out += node.value;
        break;
      case "pound":
        // `#` only exists inside a plural branch; the parser guarantees that.
        out += pound ?? "#";
        break;
      case "arg": {
        const v = requireValue(vals, node.name);
        out += v instanceof Date ? v.toISOString() : String(v);
        break;
      }
      case "number":
        out += formatNumber(locale, requireNumber(vals, node.name), node.style);
        break;
      case "datetime":
        out += formatDateTime(
          locale,
          requireValue(vals, node.name),
          node.type,
          node.style,
          node.name,
        );
        break;
      case "select": {
        const raw = requireValue(vals, node.name);
        const branch = node.options[String(raw)] ?? node.options.other;
        if (!branch) {
          throw new MessageFormatError(
            "invalid-argument",
            `select "${node.name}" has no branch for "${String(raw)}" and no "other"`,
            node.name,
          );
        }
        out += render(branch, locale, vals, pound);
        break;
      }
      case "plural": {
        const n = requireNumber(vals, node.name);
        const adjusted = n - node.offset;
        const branch =
          node.options[`=${n}`] ??
          node.options[pluralCategory(locale, adjusted, node.ordinal)] ??
          node.options.other;
        if (!branch) {
          // No `other` branch and no category match: selecting an arbitrary
          // branch would invent meaning (a "1 item" label for 7 items), so
          // this is a defect the caller must recover from, not paper over.
          throw new MessageFormatError(
            "malformed-message",
            `plural "${node.name}" has no matching branch and no "other"`,
            node.name,
          );
        }
        out += render(branch, locale, vals, formatNumber(locale, adjusted));
        break;
      }
    }
  }
  return out;
}

/* ---------------------------------- API ----------------------------------- */

/**
 * Format an ICU message. Throws `MessageFormatError` rather than emitting
 * partially-resolved template syntax — see the module header.
 */
/** Locale-aware date string for display fields (never slice an ISO). */
export function formatDate(locale: string, iso: string | Date, style: keyof typeof DATE_STYLES = "medium"): string {
  return formatDateTime(locale, new Date(iso), "date", style, "date");
}

export function formatMessage(message: string, locale: string, vals?: Vals): string {
  const ast = parse(message);
  // Fast path: a message with no placeholders needs no arguments at all.
  if (ast.length === 1 && ast[0].kind === "text") return ast[0].value;
  if (ast.length === 0) return "";
  return render(ast, locale, vals ?? {}, null);
}

export type FormatOutcome =
  | { ok: true; value: string }
  | { ok: false; error: MessageFormatError };

/** Non-throwing `formatMessage`, for callers that own the recovery decision. */
export function tryFormatMessage(message: string, locale: string, vals?: Vals): FormatOutcome {
  try {
    return { ok: true, value: formatMessage(message, locale, vals) };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof MessageFormatError
          ? err
          : new MessageFormatError("malformed-message", String(err)),
    };
  }
}

/**
 * The argument names a message requires, for build-time call-site validation.
 * Throws `MessageFormatError` when the source itself is not valid ICU.
 */
export type MessageArgumentKind = "text" | "number" | "date";

/**
 * What KIND of value each argument needs. A plural/selectordinal count and a
 * `{n, number}` need a number; `{d, date}`/`{d, time}` need a date; everything
 * else takes text. Call-site checking uses this to catch an argument that is
 * supplied but unusable — the `{ days }` for an "ends {date}" message.
 */
export function messageArgumentKinds(message: string): Record<string, MessageArgumentKind> {
  const kinds: Record<string, MessageArgumentKind> = {};
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.kind === "text" || node.kind === "pound") continue;
      const kind: MessageArgumentKind =
        node.kind === "number" || node.kind === "plural"
          ? "number"
          : node.kind === "datetime"
            ? "date"
            : "text";
      // A stricter requirement wins: an argument used as a count anywhere must
      // be a number, even if it is also interpolated as plain text.
      if (kinds[node.name] === undefined || kind !== "text") kinds[node.name] = kind;
      if (node.kind === "select" || node.kind === "plural") {
        for (const branch of Object.values(node.options)) walk(branch);
      }
    }
  };
  walk(parse(message));
  return kinds;
}

export function messageArguments(message: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.kind === "text" || node.kind === "pound") continue;
      names.add(node.name);
      if (node.kind === "select" || node.kind === "plural") {
        for (const branch of Object.values(node.options)) walk(branch);
      }
    }
  };
  walk(parse(message));
  return [...names];
}
