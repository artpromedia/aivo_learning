/**
 * First-party client crash telemetry — the shared wire contract.
 *
 * The mobile app ships NO third-party crash/analytics SDK (a store-privacy
 * commitment: `docs/mobile-app/21-store-review-package.md` §2.1), which meant
 * a field crash arrived as an App Review screenshot instead of a stack trace.
 * This module is the first-party replacement: the client posts a small,
 * PII-scrubbed, ANONYMOUS report to `POST /api/client-errors`, which lands it
 * in the structured server log (`client_error_report`) with the component
 * stack attached.
 *
 * Anonymity is a design invariant, not a default: reports carry NO user id,
 * no tenant id, no auth header, and the route never resolves an actor — so
 * the store declaration is "Diagnostics → Crash Data, NOT linked to identity"
 * and stays true by construction. The only context fields are code-owned
 * identifiers (screen id, boundary scope, role label) and platform/bundle
 * versions needed to reproduce.
 *
 * Pure module (no react, no react-native, no next): both the mobile reporter
 * (`apps/mobile/src/crashReport.ts`) and the BFF route sanitize through the
 * SAME function, so a hostile or buggy client cannot push anything past the
 * limits below — the server re-sanitizes rather than trusting the sender.
 */

/** One caught client error, as sent on the wire. */
export interface ClientErrorReport {
  /** Error class name ("TypeError"). */
  name: string;
  /** Error message — truncated + PII-redacted (see redactText). */
  message: string;
  /** Truncated component stack (render errors) or JS stack (global errors). */
  stack: string;
  /**
   * Where it was caught: "root" (app-level boundary), "global" (unhandled JS
   * error outside render), or the screen id of a screen-scoped boundary.
   */
  scope: string;
  /** The active screen id when the error fired (code-owned constant). */
  screen: string;
  /** Coarse role label ("parent" | "learner" | …) — never an id. */
  role: string;
  /** True when the global handler flagged the error fatal. */
  fatal: boolean;
  /** "ios" | "android" | "web". */
  platform: string;
  /** OS version string ("26.6"). */
  osVersion: string;
  /** expo-updates updateId — identifies the exact OTA bundle. */
  updateId: string;
  /** expo-updates runtimeVersion — the native fingerprint the bundle runs on. */
  runtimeVersion: string;
  /** Client clock, ISO — the server logs its own receive time separately. */
  occurredAt: string;
  /** How many identical errors were coalesced into this report (>= 1). */
  count: number;
}

/** Field caps — enforced client-side before send AND server-side on receipt. */
export const CLIENT_ERROR_LIMITS = {
  name: 120,
  message: 400,
  stack: 4000,
  scope: 64,
  screen: 64,
  role: 32,
  platform: 16,
  osVersion: 32,
  updateId: 64,
  runtimeVersion: 64,
  occurredAt: 40,
  /** Max request body the route will read. */
  bodyBytes: 32_768,
  /** Max coalesced-count a single report may claim. */
  count: 1000,
} as const;

/**
 * Redact obvious PII carriers from free-ish text (error messages can embed
 * whatever a throwing call site interpolated). Deliberately aggressive —
 * a mangled error message is recoverable, a leaked address is not:
 *   - anything@anything → [email]. The run is ANY non-space characters, not
 *     a word-character pattern: internationalized addresses ("josé@familia.mx")
 *     and partial addresses cut mid-TLD must redact too, and both fail a
 *     \w-based pattern.
 *   - bearer/token-looking blobs (24+ base64ish chars) → [token]
 *   - long digit runs (7+) AND separator-formatted digit groups
 *     ("555-123-4567", "555 123 4567") → [digits]
 */
export function redactText(text: string): string {
  return text
    .replace(/\S+@\S+/g, "[email]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[token]")
    .replace(/\d[\d\s().+-]{5,}\d/g, "[digits]")
    .replace(/\d{7,}/g, "[digits]");
}

/**
 * Stack-aware redaction. Release Hermes/Metro bundles are one multi-megabyte
 * line, so production frames carry 7-8 digit column offsets ("address at
 * index.android.bundle:1:2846204") — exactly what source-map symbolication
 * needs and exactly what the generic digit rule would destroy. Frame
 * positions (`:line:col`) are lifted out behind  sentinels before the
 * generic rules run, then restored, so a production stack stays
 * symbolicatable while everything else is scrubbed as usual. The sentinel
 * cannot pre-exist: cleanString strips control characters BEFORE redaction.
 * (JSC-style "fn@bundle:l:c" frames still collapse under the email rule —
 * acceptable: release builds run Hermes, whose frames carry no "@".)
 */
export function redactStackText(text: string): string {
  const spans: string[] = [];
  const shielded = text.replace(/:\d+:\d+\b/g, (m) => {
    spans.push(m);
    return `\u0001${spans.length - 1}\u0001`;
  });
  return redactText(shielded).replace(/\u0001(\d+)\u0001/g, (_, i: string) => spans[Number(i)] ?? "");
}

type CleanMode = "plain" | "redact" | "stack";

function cleanString(value: unknown, max: number, mode: CleanMode = "plain"): string {
  if (typeof value !== "string") return "";
  // TRUNCATE FIRST: the email pattern in redactText backtracks quadratically
  // on long non-matching runs, and this sanitizer also runs server-side on
  // hostile bodies - redacting an unbounded string is a CPU-DoS vector. The
  // final slice enforces the cap (redactions can GROW text:
  // "a@b.c" -> "[email]").
  const bounded = value.length > max + 256 ? value.slice(0, max + 256) : value;
  // Collapse control characters (newlines included: the report is logged as
  // one JSON line, and stripping them means a hostile stack can't forge
  // extra structured-log lines). Must run BEFORE redaction - redactStackText's
  // sentinel is a control character and relies on not pre-existing.
  // eslint-disable-next-line no-control-regex
  let s = bounded.replace(/[\u0000-\u001f\u007f]+/g, " ");
  if (mode === "redact") s = redactText(s);
  else if (mode === "stack") s = redactStackText(s);
  const cut = value.length > bounded.length || s.length > max;
  if (s.length > max) s = s.slice(0, max);
  // Either cut leaves the text ending mid-token, and a cut can slice through
  // a PII carrier the redactors then fail to recognize (a redaction earlier
  // in the text can SHRINK it, pulling a boundary fragment back under the
  // cap). Dropping the final partial token costs nothing meaningful and
  // closes the fragment leak. Redaction placeholders are kept: they are
  // already safe, and a fully-redacted field must not collapse to empty.
  if (cut && mode !== "plain") {
    const tail = s.match(/(\S+)\s*$/);
    if (tail && tail.index !== undefined && !/^\[(?:email|token|digits)\]$/.test(tail[1])) {
      s = s.slice(0, tail.index).trimEnd();
    }
  }
  return s;
}

/**
 * Normalize an untrusted value into a ClientErrorReport, or null when it is
 * not even report-shaped. Never throws. Unknown keys are DROPPED (the report
 * is rebuilt field by field), so a client cannot smuggle extra data into the
 * server log through this channel.
 */
export function sanitizeClientErrorReport(input: unknown): ClientErrorReport | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const r = input as Record<string, unknown>;
  const L = CLIENT_ERROR_LIMITS;
  const name = cleanString(r.name, L.name) || "Error";
  const message = cleanString(r.message, L.message, "redact");
  const stack = cleanString(r.stack, L.stack, "stack");
  // A report with neither message nor stack carries nothing actionable.
  if (!message && !stack) return null;
  const count = typeof r.count === "number" && Number.isFinite(r.count)
    ? Math.min(Math.max(1, Math.round(r.count)), L.count)
    : 1;
  return {
    name,
    message,
    stack,
    scope: cleanString(r.scope, L.scope) || "unknown",
    screen: cleanString(r.screen, L.screen) || "unknown",
    role: cleanString(r.role, L.role) || "unknown",
    fatal: r.fatal === true,
    platform: cleanString(r.platform, L.platform) || "unknown",
    osVersion: cleanString(r.osVersion, L.osVersion),
    updateId: cleanString(r.updateId, L.updateId),
    runtimeVersion: cleanString(r.runtimeVersion, L.runtimeVersion),
    occurredAt: cleanString(r.occurredAt, L.occurredAt),
    count,
  };
}

/** Coalescing key: the same error at the same place is ONE report + a count. */
export function clientErrorKey(r: Pick<ClientErrorReport, "name" | "message" | "scope" | "screen">): string {
  return `${r.name}|${r.message}|${r.scope}|${r.screen}`;
}
