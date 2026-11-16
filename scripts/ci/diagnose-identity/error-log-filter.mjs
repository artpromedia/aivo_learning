/**
 * Identity-svc error-log filter — runs ON THE RUNNER, reading
 * `kubectl logs --timestamps` output from stdin. Keeps only error-shaped
 * entries so operators can find the stack trace behind a 5xx without wading
 * through request noise, and masks personal data:
 *   - pino JSON lines with level >= 50 (error/fatal), an `err` object, or a
 *     response status >= 500;
 *   - non-JSON lines that look like stack traces.
 * An error entry's failure facts (stage, sqlstate, constraint, table, ref,
 * build_sha, session_id, err_message) are printed under it when present.
 * Email addresses are masked everywhere; authorization header values are
 * redacted. Prints at most the LAST 80 matches plus a total count.
 */
import { createInterface } from "node:readline";

const MAX_PRINTED = 80;

/**
 * Diagnostic facts a service logs beside the message of a failure: which stage
 * failed, the Postgres error class, the constraint and table, and the support
 * reference the client was shown. None of them is personal data; the values
 * still pass through the same masking as every other printed line.
 */
const FACT_KEYS = ["stage", "sqlstate", "constraint", "table", "ref", "build_sha", "session_id", "err_message"];

/**
 * Named events printed although they are logged below error level, with the
 * facts each carries. The web BFF writes `baseline_contributors.leg_failed`
 * for every invite-and-require composite that did not complete; by its own
 * rule the line holds statuses, fixed step names, machine codes and request
 * ids only, no person's data.
 */
const NAMED_EVENTS = {
  "baseline_contributors.leg_failed": ["operation", "leg", "step", "status", "code", "retryable", "requestId", "correlationId"],
};

/**
 * Optional: request lines answered 400 or above whose path contains this text
 * are printed too. A refused invitation or a rate limit is a 4xx request
 * line, not an error entry. Anything but letters, digits and / _ - . turns
 * the option off.
 */
const PATH_CONTAINS = /^[A-Za-z0-9/_.-]{1,80}$/.test(process.env.DIAG_PATH_CONTAINS ?? "") ? process.env.DIAG_PATH_CONTAINS : null;

const statusOf = (json) => json.res?.statusCode ?? json.statusCode ?? json.status_code;
const pathOf = (json) => json.req?.url ?? json.path ?? json.url;

const oneLine = (value, max) => String(value).replace(/\s+/g, " ").slice(0, max);

/**
 * A query error's message is the statement followed by "params:" and the bound
 * values. The statement holds placeholders only, so it is printed; the values
 * are a learner's data and never are. What a NOT NULL or type failure needs is
 * which positions were empty, so only those positions are reported.
 */
function failedQueryFacts(message) {
  const at = message.search(/\sparams:/);
  if (!message.startsWith("Failed query:") || at === -1) return oneLine(message, 400);
  const params = message.slice(at).replace(/^\sparams:/, "").trim().split(",");
  const empty = params.flatMap((p, i) => (p.trim() === "" ? [i + 1] : []));
  return `${oneLine(message.slice(0, at), 2500)} | params: ${params.length} bound, empty at positions [${empty.join(", ")}]`;
}

const maskEmails = (s) =>
  s.replace(
    /([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    "$1***@$2",
  );
const redactAuth = (s) =>
  s.replace(/("authorization"\s*:\s*")[^"]*(")/gi, "$1<redacted>$2");
const clean = (s) => redactAuth(maskEmails(s));

function parseLine(raw) {
  // kubectl --timestamps prefixes an RFC3339 stamp; JSON starts at the first brace.
  const brace = raw.indexOf("{");
  if (brace === -1) return { json: null, raw };
  try {
    return { json: JSON.parse(raw.slice(brace)), raw };
  } catch {
    return { json: null, raw };
  }
}

function isErrorEntry(json) {
  if (!json) return false;
  const level = json.level;
  if (typeof level === "number" && level >= 50) return true;
  if (typeof level === "string" && (level === "error" || level === "fatal"))
    return true;
  if (json.err) return true;
  if (typeof json.msg === "string" && Object.hasOwn(NAMED_EVENTS, json.msg)) return true;
  const status = statusOf(json);
  if (typeof status !== "number") return false;
  if (status >= 500) return true;
  const path = pathOf(json);
  return PATH_CONTAINS !== null && status >= 400 && typeof path === "string" && path.includes(PATH_CONTAINS);
}

function renderEntry(json) {
  const time = json.time ?? json.timestamp ?? "";
  const when =
    typeof time === "number" ? new Date(time).toISOString() : String(time);
  // The path without its query string: a query can carry an address or a token.
  const path = pathOf(json);
  const method = json.req?.method ?? json.method ?? "";
  const req = typeof path === "string" ? ` ${method} ${path.split("?")[0]}` : "";
  const code = statusOf(json);
  const status = typeof code === "number" ? ` status=${code}` : "";
  const head = `- ${when} [${json.level ?? "?"}] ${json.msg ?? ""}${req}${status}`;
  const lines = [clean(head)];
  const facts = FACT_KEYS.filter((k) => json[k] !== undefined && json[k] !== null).map((k) =>
    k === "err_message" ? `err_message=${failedQueryFacts(String(json[k]))}` : `${k}=${oneLine(json[k], 400)}`,
  );
  if (facts.length > 0) lines.push(clean(`    ${facts.join(" ")}`));
  const named = typeof json.msg === "string" && Object.hasOwn(NAMED_EVENTS, json.msg) ? NAMED_EVENTS[json.msg] : [];
  const eventFacts = named.filter((k) => json[k] !== undefined && json[k] !== null).map((k) => `${k}=${oneLine(json[k], 120)}`);
  if (eventFacts.length > 0) lines.push(clean(`    ${eventFacts.join(" ")}`));
  // The request hook of @aivo/observability logs the thrown error flat: `err`
  // is the message, beside `err_cause`, `err_name`, `err_code`, `cause_code`
  // and `stack`. A failed query's message carries the bound values, so it goes
  // through failedQueryFacts, and only the frames of the stack are printed
  // (its first line repeats the message).
  if (typeof json.err === "string") {
    lines.push(clean(`    err=${failedQueryFacts(json.err)}`));
    const flat = ["err_name", "err_code", "cause_code", "err_cause", "request_id"]
      .filter((k) => json[k] !== undefined && json[k] !== null)
      .map((k) => `${k}=${oneLine(json[k], 300)}`);
    if (flat.length > 0) lines.push(clean(`    ${flat.join(" ")}`));
  }
  if (typeof json.stack === "string") {
    const frames = json.stack.split("\n").filter((line) => /^\s*at\s/.test(line)).slice(0, 12);
    for (const frame of frames) lines.push(clean(`    ${frame.trim()}`));
  }
  const err = typeof json.err === "object" ? json.err : null;
  if (err) {
    if (err.type || err.message) {
      lines.push(
        clean(`    err: ${err.type ?? "Error"}: ${err.message ?? ""}`),
      );
    }
    if (typeof err.stack === "string") {
      for (const s of err.stack.split("\n").slice(0, 12))
        lines.push(clean(`    ${s}`));
    }
  }
  return lines.join("\n");
}

const STACKY = /\bat .+\(|Error:|Unhandled|exception/i;

const matches = [];
let linesRead = 0;
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (raw) => {
  linesRead += 1;
  const { json } = parseLine(raw);
  if (json) {
    if (isErrorEntry(json)) matches.push(renderEntry(json));
  } else if (STACKY.test(raw)) {
    matches.push(clean(`- ${raw.slice(0, 500)}`));
  }
});
rl.on("close", () => {
  console.log(
    `== ${process.env.DIAG_SERVICE ?? "service"} error-shaped log entries: ${matches.length} in window (${linesRead} log lines read) ==`,
  );
  if (matches.length === 0) {
    console.log(
      "  (none — if the 5xx is recent, widen the window; if it never appears here, the error is upstream of this service)",
    );
  }
  for (const m of matches.slice(-MAX_PRINTED)) console.log(m);
  if (matches.length > MAX_PRINTED) {
    console.log(
      `  ... ${matches.length - MAX_PRINTED} earlier entries omitted`,
    );
  }
});
