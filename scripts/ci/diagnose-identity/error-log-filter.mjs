/**
 * Identity-svc error-log filter — runs ON THE RUNNER, reading
 * `kubectl logs --timestamps` output from stdin. Keeps only error-shaped
 * entries so operators can find the stack trace behind a 5xx without wading
 * through request noise, and masks personal data:
 *   - pino JSON lines with level >= 50 (error/fatal), an `err` object, or a
 *     response status >= 500;
 *   - non-JSON lines that look like stack traces.
 * Email addresses are masked everywhere; authorization header values are
 * redacted. Prints at most the LAST 80 matches plus a total count.
 */
import { createInterface } from "node:readline";

const MAX_PRINTED = 80;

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

const FACT_FIELDS = [
  "stage",
  "sqlstate",
  "constraint",
  "table",
  "err_message",
  "ref",
  "build_sha",
];

function renderEntry(json) {
  const time = json.time ?? json.timestamp ?? "";
  const when =
    typeof time === "number" ? new Date(time).toISOString() : String(time);
  const req = json.req ? ` ${json.req.method ?? ""} ${json.req.url ?? ""}` : "";
  const status = json.res?.statusCode ? ` status=${json.res.statusCode}` : "";
  const head = `- ${when} [${json.level ?? "?"}] ${json.msg ?? ""}${req}${status}`;
  const lines = [clean(head)];
  // Services that log a failure as flat fields instead of an `err` object
  // (assessment-svc's baseline finalizer: stage + Postgres facts + support
  // ref). An allowlist, so nothing else on the line is ever printed.
  const facts = FACT_FIELDS.filter(
    (k) => json[k] !== undefined && json[k] !== null && json[k] !== "",
  ).map((k) => `${k}=${String(json[k]).slice(0, 300)}`);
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
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (raw) => {
  const { json } = parseLine(raw);
  if (json) {
    if (isErrorEntry(json)) matches.push(renderEntry(json));
  } else if (STACKY.test(raw)) {
    matches.push(clean(`- ${raw.slice(0, 500)}`));
  }
});
rl.on("close", () => {
  console.log(
    `== ${process.env.DIAG_SERVICE ?? "service"} error-shaped log entries: ${matches.length} in window ==`,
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
