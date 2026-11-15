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
  const status = json.res?.statusCode ?? json.statusCode;
  return typeof status === "number" && status >= 500;
}

function renderEntry(json) {
  const time = json.time ?? json.timestamp ?? "";
  const when =
    typeof time === "number" ? new Date(time).toISOString() : String(time);
  const req = json.req ? ` ${json.req.method ?? ""} ${json.req.url ?? ""}` : "";
  const status = json.res?.statusCode ? ` status=${json.res.statusCode}` : "";
  const head = `- ${when} [${json.level ?? "?"}] ${json.msg ?? ""}${req}${status}`;
  const lines = [clean(head)];
  const facts = FACT_KEYS.filter((k) => json[k] !== undefined && json[k] !== null).map((k) =>
    k === "err_message" ? `err_message=${failedQueryFacts(String(json[k]))}` : `${k}=${oneLine(json[k], 400)}`,
  );
  if (facts.length > 0) lines.push(clean(`    ${facts.join(" ")}`));
  const err = json.err;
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
