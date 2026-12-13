/**
 * Lesson-request log filter: runs ON THE RUNNER, reading
 * `kubectl logs --prefix --timestamps` output for learning-svc or ai-svc
 * from stdin, and prints what those services logged about one or more lesson
 * prepare requests (the `lsp-…` ids the served-lesson gate prints).
 *
 * Why a window and not only the id: learning-svc writes its route and
 * generator lines through one module-level logger (src/lib/route-log.ts), so
 * `lesson_shell.prepare_trace` carries the request id but `lesson_gen.*`,
 * `lesson_reserve*` and `lesson_reserve_empty` do not. The filter finds the
 * lines that name an id, then prints the lesson, reserve and generation lines
 * and every warning or error logged from DIAG_WINDOW_BEFORE_S seconds before
 * the first match to DIAG_WINDOW_AFTER_S seconds after the last one.
 * DIAG_FROM and DIAG_TO (ISO times) add a fixed window, for a service that
 * never saw the id (ai-svc logs `request_id` only when the caller forwards
 * x-request-id).
 *
 * Output is an allowlist, not a redaction: only the keys in SAFE_KEYS and
 * SAFE_ARRAY_KEYS are printed with their values, and the names (never the
 * values) of every other key are listed so a reader knows what was withheld.
 * Strings are cut to 200 characters, email addresses masked, UUIDs replaced by
 * <uuid>, bearer values and query strings dropped. Nothing a learner typed,
 * no lesson text and no learner id reaches the output. At most MAX_PRINTED
 * entries are printed.
 *
 * Env: DIAG_REQUEST_IDS (comma-separated, each 6–64 of A-Z a-z 0-9 _ -),
 * DIAG_SERVICE, DIAG_WINDOW_BEFORE_S (default 420), DIAG_WINDOW_AFTER_S
 * (default 60), DIAG_FROM, DIAG_TO.
 */
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const MAX_PRINTED = 200;

/** Scalar keys printed with their values. Ids, codes, timings and verdicts only. */
export const SAFE_KEYS = new Set([
  "event", "msg", "message", "level", "service",
  "requestId", "request_id", "reqId",
  "tutorSlug", "tutor_slug", "contentSource", "reserveHit", "freshReason",
  "composeMs", "gateMs", "persistMs", "elapsedMs", "durationMs", "duration_ms", "latency_ms",
  "verdictSource", "verdictOutcome", "verdictId", "reviewErrorCode", "lessonDigestPrefix",
  "scriptRetired", "templateFallbackNext", "tryingAnotherCandidate",
  "reason", "stage", "cell", "format", "trigger", "outcome", "state", "attempt", "retryable",
  "status", "statusCode", "status_code", "code", "error", "error_code", "err_name", "err_code",
  "err_type", "cause_code", "sqlstate", "constraint", "table",
  "route", "path", "method", "provider", "model", "model_id", "bridge", "endpoint_host",
  "qualityScore", "build_sha", "image_digest", "gradeBand", "grade_band",
  // ai-svc bridge and routing telemetry (closed keys, no content).
  "stop_reason", "finish_reason", "streamed", "prompt_tokens", "completion_tokens", "cache_read_tokens",
  "cost_cents", "served_by", "served_model", "requested_model", "model_version", "prompt_version",
  "cache_hit", "durable", "deployment", "served_pool", "category", "task_type", "taskType", "receipt_id",
]);

/** Array keys printed with their (string or number) members. */
export const SAFE_ARRAY_KEYS = new Set([
  "problems", "safeReasonCodes", "failedGates", "reviewFailureReasons", "fallbacksTried",
  "objectiveDriftFamilies", "reasons", "codes",
]);

/** Nested objects whose safe scalar keys are printed as parent.key. */
const SAFE_NESTED = new Set(["diagnostic", "stageTimingsMs", "err", "res", "req"]);

/**
 * ai-svc routing receipt objects, printed whole as compact JSON (cut at 600
 * characters). routing_receipts.py records them as ADR 0024 attribution with
 * closed keys and no content: which validation refused a response, and why.
 */
const SAFE_JSON_OBJECTS = new Set(["validation", "escalation", "routing", "model_attribution", "details"]);

/** A thrown error's message may carry a downstream envelope worth reading in full. */
const LONG_TEXT = new Set(["err.message"]);

const CONTEXT_EVENT = /^(lesson_gen|lesson_shell|lesson_reserve|lesson_studio|lesson_generation)[._]|^reserve_depth|^test_bridge|^routing_receipt|^generate[._]/;
const CONTEXT_TEXT = /lesson|generat|bridge|schema_invalid|ai_unreachable|reserve/i;

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL = /([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const BEARER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;

/** A value as it may be printed. */
export function safeText(value, max = 200) {
  return String(value)
    .replace(/\s+/g, " ")
    .replace(BEARER, "$1 <redacted>")
    .replace(EMAIL, "$1***@$2")
    .replace(UUID, "<uuid>")
    .slice(0, max);
}

/** Request ids from the env, or an error naming the first bad one. */
export function parseRequestIds(raw) {
  const ids = String(raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const id of ids) {
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return { ids: [], error: `request id '${safeText(id, 70)}' is not 6–64 of A-Z a-z 0-9 _ -` };
  }
  return { ids, error: null };
}

/**
 * One `kubectl logs --prefix --timestamps` line: an optional `[pod/…/container]`
 * prefix, an RFC 3339 stamp, then the container's line (JSON from the first brace).
 */
export function parseLine(raw) {
  let rest = raw;
  let pod = null;
  const prefix = /^\[([^\]]+)\]\s+/.exec(rest);
  if (prefix) {
    const parts = prefix[1].split("/");
    pod = parts.length >= 2 ? parts[1] : prefix[1];
    rest = rest.slice(prefix[0].length);
  }
  let ts = null;
  const stamp = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s+/.exec(rest);
  if (stamp) {
    ts = Date.parse(stamp[1]);
    rest = rest.slice(stamp[0].length);
  }
  let json = null;
  const brace = rest.indexOf("{");
  if (brace !== -1) {
    try {
      const parsed = JSON.parse(rest.slice(brace));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) json = parsed;
    } catch {
      json = null;
    }
  }
  return { pod, ts: Number.isFinite(ts) ? ts : null, json, text: rest };
}

function levelRank(level) {
  if (typeof level === "number") return level >= 50 ? 3 : level >= 40 ? 2 : 1;
  const l = String(level ?? "").toLowerCase();
  if (l === "error" || l === "fatal" || l === "critical") return 3;
  if (l === "warn" || l === "warning") return 2;
  return 1;
}

/** Whether a line inside the window is worth printing without naming an id. */
export function isContextLine(json) {
  if (!json) return false;
  if (levelRank(json.level) >= 2) return true;
  const name = typeof json.event === "string" ? json.event : typeof json.msg === "string" ? json.msg : "";
  if (CONTEXT_EVENT.test(name)) return true;
  const where = typeof json.route === "string" ? json.route : typeof json.path === "string" ? json.path : "";
  if (/generate/i.test(where)) return true;
  const text = typeof json.message === "string" ? json.message : typeof json.msg === "string" ? json.msg : "";
  return CONTEXT_TEXT.test(text);
}

function scalar(value) {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}

/** The allowlisted facts of one JSON line. */
export function renderFacts(json) {
  const facts = [];
  const withheld = [];
  for (const [key, value] of Object.entries(json)) {
    if (["time", "timestamp", "pid", "hostname", "v"].includes(key)) continue;
    if (SAFE_KEYS.has(key) && scalar(value)) {
      const text = key === "path" ? String(value).split("?")[0] : value;
      facts.push(`${key}=${safeText(text)}`);
    } else if (SAFE_ARRAY_KEYS.has(key) && Array.isArray(value)) {
      const members = value.filter(scalar).slice(0, 12).map((m) => safeText(m, 160));
      facts.push(`${key}=[${members.join("; ")}]`);
    } else if (SAFE_JSON_OBJECTS.has(key) && value && typeof value === "object") {
      facts.push(`${key}=${safeText(JSON.stringify(value), 600)}`);
    } else if (SAFE_NESTED.has(key) && value && typeof value === "object" && !Array.isArray(value)) {
      for (const [k, v] of Object.entries(value)) {
        if ((SAFE_KEYS.has(k) || k === "type" || k === "name") && scalar(v)) {
          const text = k === "path" || k === "url" ? String(v).split("?")[0] : v;
          facts.push(`${key}.${k}=${safeText(text, LONG_TEXT.has(`${key}.${k}`) ? 1000 : 200)}`);
        } else if (key === "stageTimingsMs" && typeof v === "number") {
          facts.push(`${key}.${safeText(k, 40)}=${v}`);
        }
      }
    } else {
      withheld.push(safeText(key, 40));
    }
  }
  if (withheld.length > 0) facts.push(`withheld_keys=[${withheld.join(", ")}]`);
  return facts;
}

/**
 * ai-svc logs structured events as JSON text in `message`
 * (`logger.info(json.dumps({...}))`). Parse it so the allowlist applies to
 * its keys; a message that is not a JSON object is left as it is.
 */
export function unwrapMessage(json) {
  if (!json || typeof json.message !== "string" || !json.message.trimStart().startsWith("{")) return json;
  try {
    const inner = JSON.parse(json.message);
    if (!inner || typeof inner !== "object" || Array.isArray(inner)) return json;
    const { message: _outer, ...rest } = json;
    return { ...rest, ...inner };
  } catch {
    return json;
  }
}

/** The whole filter over an array of raw lines; returns the printable report lines. */
export function filterLines(rawLines, env) {
  const { ids, error } = parseRequestIds(env.DIAG_REQUEST_IDS);
  if (error) return { error, lines: [] };
  const before = Number(env.DIAG_WINDOW_BEFORE_S ?? 420) * 1000;
  const after = Number(env.DIAG_WINDOW_AFTER_S ?? 60) * 1000;
  const from = env.DIAG_FROM ? Date.parse(env.DIAG_FROM) : null;
  const to = env.DIAG_TO ? Date.parse(env.DIAG_TO) : null;
  if ((env.DIAG_FROM && !Number.isFinite(from)) || (env.DIAG_TO && !Number.isFinite(to))) {
    return { error: "DIAG_FROM and DIAG_TO must be ISO times", lines: [] };
  }
  if (ids.length === 0 && !(Number.isFinite(from) && Number.isFinite(to))) {
    return { error: "give DIAG_REQUEST_IDS, or both DIAG_FROM and DIAG_TO", lines: [] };
  }

  const parsed = rawLines.map(parseLine).map((p) => ({ ...p, json: unwrapMessage(p.json) }));
  const named = new Set();
  const hitsPerId = Object.fromEntries(ids.map((id) => [id, 0]));
  let first = null;
  let last = null;
  parsed.forEach((p, i) => {
    const hit = ids.filter((id) => p.text.includes(id));
    if (hit.length === 0) return;
    named.add(i);
    for (const id of hit) hitsPerId[id] += 1;
    if (p.ts !== null) {
      first = first === null ? p.ts : Math.min(first, p.ts);
      last = last === null ? p.ts : Math.max(last, p.ts);
    }
  });
  const windows = [];
  if (first !== null) windows.push([first - before, last + after]);
  if (Number.isFinite(from) && Number.isFinite(to)) windows.push([from, to]);
  const inWindow = (ts) => ts !== null && windows.some(([a, b]) => ts >= a && ts <= b);

  const entries = [];
  parsed.forEach((p, i) => {
    const isNamed = named.has(i);
    if (!isNamed && !(inWindow(p.ts) && isContextLine(p.json))) return;
    const when = p.ts !== null ? new Date(p.ts).toISOString() : "?";
    const pod = p.pod ? safeText(p.pod, 60) : "-";
    const mark = isNamed ? "*" : "-";
    if (p.json) {
      const head = safeText(p.json.event ?? p.json.msg ?? p.json.message ?? "", 160);
      entries.push(`${mark} ${when} ${pod} [${safeText(p.json.level ?? "?", 10)}] ${head}`);
      const facts = renderFacts(p.json);
      if (facts.length > 0) entries.push(`    ${facts.join(" ")}`);
    } else {
      // A non-JSON line is printed only when it names an id, and then cut short.
      entries.push(`${mark} ${when} ${pod} [text] ${safeText(p.text, 200)}`);
    }
  });

  const out = [];
  const service = safeText(env.DIAG_SERVICE ?? "service", 40);
  out.push(`== ${service}: ${rawLines.length} log lines read ==`);
  for (const id of ids) out.push(`  request ${id}: ${hitsPerId[id]} line(s) name it`);
  out.push(
    windows.length > 0
      ? `  window(s): ${windows.map(([a, b]) => `${new Date(a).toISOString()} to ${new Date(b).toISOString()}`).join(", ")}`
      : "  no line names a request id and no fixed window was given: nothing to print (the id may be older than the pod's log, or this service never saw it)",
  );
  out.push("  '*' names a request id; '-' is a lesson, reserve or generation line, or a warning or error, inside a window");
  const printed = entries.filter((e) => !e.startsWith("    ")).length;
  if (printed > MAX_PRINTED) {
    // Keep whole entries: count heads from the end.
    let heads = 0;
    let cut = entries.length;
    for (let i = entries.length - 1; i >= 0; i--) {
      if (!entries[i].startsWith("    ")) heads += 1;
      if (heads > MAX_PRINTED) {
        cut = i + 1;
        break;
      }
    }
    out.push(`  ... ${printed - MAX_PRINTED} earlier entries omitted`);
    out.push(...entries.slice(cut));
  } else {
    out.push(...entries);
  }
  return { error: null, lines: out };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raw = [];
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => raw.push(line));
  rl.on("close", () => {
    const { error, lines } = filterLines(raw, process.env);
    if (error) {
      console.log(`::error title=Bad filter input::${error}`);
      process.exit(2);
    }
    for (const line of lines) console.log(line);
  });
}
