/**
 * Log-safe reduction of thrown values (P1 review, "Error objects").
 *
 * A thrown value passed to a logger (`log.error({ err }, "...")`) used to be
 * copied key by key: a drizzle-orm `DrizzleQueryError` carries the bound
 * query parameters twice — in its message (`Failed query: <sql>\nparams:
 * <values>`) and in its enumerable `params` field — so an address, a name or
 * a free-text value bound into an INSERT reached the log stream. The
 * postgres.js error underneath (`cause`) carries the offending values again
 * in `detail` (`Key (email)=(a@b.example) already exists.`).
 *
 * `summarizeError` keeps what an operator needs to triage a failure and
 * nothing that came from the request:
 *   - the class name, the SQLSTATE (`code`) and the constraint, table and
 *     column names the server reported;
 *   - for a query error, the statement text with its literals replaced by
 *     `?` (placeholders `$1` stay; parameter values are dropped);
 *   - for any other error, its message with addresses and query parameters
 *     removed, and its stack frames.
 * A postgres.js error's message, detail, hint, where and parameters are
 * never kept: they quote the values that failed.
 */

const SAFE_IDENT = /^[A-Za-z0-9_.:-]{1,128}$/;
const SQLSTATE = /^[0-9A-Z]{5}$/;
const EMAIL_GLOBAL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const MAX_TEXT = 500;
const MAX_CAUSE_DEPTH = 3;

export interface LoggedError {
  name: string;
  code?: string;
  constraint?: string;
  table?: string;
  column?: string;
  severity?: string;
  routine?: string;
  message?: string;
  /** A query error's statement, literals replaced by `?`. */
  query?: string;
  stack?: string;
  cause?: LoggedError;
}

function safeIdent(v: unknown): string | undefined {
  return typeof v === "string" && SAFE_IDENT.test(v) ? v : undefined;
}

function truncate(s: string): string {
  return s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}…` : s;
}

/**
 * Replaces the literals in a SQL statement by `?`: single-quoted strings
 * (with `''` escapes, and E'' strings), dollar-quoted bodies and bare
 * numbers. Bind placeholders (`$1`), identifiers and keywords are kept.
 */
export function stripSqlLiterals(sql: string): string {
  return sql
    .replace(/\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$/g, "?")
    .replace(/[Ee]?'(?:[^']|'')*'/g, "?")
    .replace(/(?<![$\w])\d+(?:\.\d+)?(?!\w)/g, "?");
}

/**
 * A drizzle query error's message is `Failed query: <sql>\nparams: <values>`.
 * Reduce any text that embeds one to the literal-free statement, and replace
 * addresses anywhere in the text. Text with neither is returned unchanged.
 */
export function scrubLogText(text: string): string {
  let s = text;
  const at = s.indexOf("Failed query: ");
  if (at >= 0) {
    const rest = s.slice(at + "Failed query: ".length);
    const paramsAt = rest.search(/\n?params: /);
    const statement = paramsAt >= 0 ? rest.slice(0, paramsAt) : rest;
    s = `${s.slice(0, at)}Failed query: ${stripSqlLiterals(statement)}`;
  }
  return s.replace(EMAIL_GLOBAL, "[REDACTED_EMAIL]");
}

function isQueryError(e: Record<string, unknown>): boolean {
  return (
    typeof e.query === "string" &&
    (Array.isArray(e.params) || (typeof e.message === "string" && e.message.startsWith("Failed query: ")))
  );
}

function isDriverError(e: Record<string, unknown>): boolean {
  return (
    e.name === "PostgresError" ||
    (typeof e.code === "string" && SQLSTATE.test(e.code) && typeof e.severity === "string")
  );
}

function frames(stack: unknown): string | undefined {
  if (typeof stack !== "string") return undefined;
  const lines = stack.split("\n").filter((l) => /^\s+at /.test(l));
  return lines.length ? lines.slice(0, 15).join("\n") : undefined;
}

function className(e: Record<string, unknown>): string {
  const ctor = (e as { constructor?: { name?: unknown } }).constructor?.name;
  const n = safeIdent(e.name);
  // drizzle's DrizzleQueryError leaves `name` at "Error"; its class name is the useful one.
  if (n && n !== "Error") return n;
  return safeIdent(ctor) ?? n ?? "Error";
}

/** True for an Error instance or an error-like object (name/message + stack or code). */
export function isErrorLike(v: unknown): v is Record<string, unknown> {
  if (v instanceof Error) return true;
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.message === "string" && (typeof o.stack === "string" || isQueryError(o) || isDriverError(o));
}

export function summarizeError(err: unknown, depth = 0): LoggedError {
  if (!err || typeof err !== "object") {
    return { name: "NonError", message: truncate(scrubLogText(String(err))) };
  }
  const e = err as Record<string, unknown>;
  const name = className(e);
  const out: LoggedError = { name };

  if (isDriverError(e)) {
    const code = typeof e.code === "string" && SQLSTATE.test(e.code) ? e.code : undefined;
    if (code) out.code = code;
    const constraint = safeIdent(e.constraint_name ?? e.constraint);
    if (constraint) out.constraint = constraint;
    const table = safeIdent(e.table_name ?? e.table);
    if (table) out.table = table;
    const column = safeIdent(e.column_name ?? e.column);
    if (column) out.column = column;
    const severity = safeIdent(e.severity);
    if (severity) out.severity = severity;
    const routine = safeIdent(e.routine);
    if (routine) out.routine = routine;
  } else if (isQueryError(e)) {
    const query = truncate(stripSqlLiterals(String(e.query)));
    out.query = query;
    out.message = `Failed query: ${query}`;
  } else {
    const code = safeIdent(e.code);
    if (code) out.code = code;
    if (typeof e.message === "string") out.message = truncate(scrubLogText(e.message));
  }

  const stack = frames(e.stack);
  if (stack) out.stack = stack;
  const cause = e.cause;
  if (cause && typeof cause === "object" && depth < MAX_CAUSE_DEPTH) {
    out.cause = summarizeError(cause, depth + 1);
    // A query error has no code of its own; surface the driver's SQLSTATE.
    if (!out.code && out.cause.code) out.code = out.cause.code;
    if (!out.constraint && out.cause.constraint) out.constraint = out.cause.constraint;
  }
  return out;
}
