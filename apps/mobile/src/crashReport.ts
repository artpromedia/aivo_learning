/**
 * First-party crash reporting (best-effort, degrade-safe, anonymous).
 *
 * The app deliberately ships NO third-party crash/analytics SDK (store-privacy
 * commitment, `docs/mobile-app/21-store-review-package.md` §2.1) — which is
 * why the 2026-08-12 App Review crash arrived as a screenshot instead of a
 * stack trace. This module is the first-party replacement: every caught error
 * becomes a small, PII-scrubbed, ANONYMOUS report posted to the BFF's
 * `POST /api/client-errors`, which lands it in the structured server log.
 *
 * Capture points:
 *   - ErrorBoundary.componentDidCatch — the app-level boundary AND every
 *     screen-scoped boundary report here with their scope, so a contained
 *     screen failure is just as visible as a full-shell one.
 *   - installGlobalErrorReporter() — wraps RN's ErrorUtils global handler for
 *     fatal/non-render JS errors, then ALWAYS defers to the previous handler
 *     (dev redbox and native crash behavior are untouched).
 *
 * Privacy invariants (matching the wire contract in `@/lib/client-errors`):
 *   - NO Authorization header — the report must not be linkable to a user.
 *     `authHeaders()` is deliberately not used; only the surface marker rides
 *     along. The server never resolves an actor on this route either.
 *   - Message/stack are redacted (emails, long digit runs, token-like blobs)
 *     and truncated BEFORE leaving the device, via the same shared sanitizer
 *     the server re-applies.
 *   - Context is code-owned identifiers only: screen id, boundary scope,
 *     coarse role label, platform/OS, and the expo-updates bundle identity
 *     (updateId/runtimeVersion — which exact JS is running).
 *
 * Delivery is fire-and-forget with a tiny in-memory queue: offline reports
 * wait (max 10, oldest dropped) and flush on the next report attempt. Repeats
 * of the same error within a minute coalesce into a count instead of a flood,
 * and a session sends at most 20 reports — telemetry must never become the
 * app's own noisy failure mode.
 */
import { Platform } from "react-native";
import { apiUrl, CLIENT_SURFACE } from "@/lib/api/wire/base";
import {
  clientErrorKey,
  sanitizeClientErrorReport,
  type ClientErrorReport,
} from "@/lib/client-errors";

const REPORT_PATH = "/api/client-errors";
const DEDUPE_WINDOW_MS = 60_000;
const MAX_REPORTS_PER_SESSION = 20;
const MAX_QUEUE = 10;

// ── ambient context (set by the shell; code-owned identifiers only) ──────────
let currentScreen = "unknown";
let currentRole = "signed-out";

/** AppContext calls this on every screen/role change so global errors carry
 *  the surface they fired on. Values are code constants, never user data. */
export function noteScreenContext(screen: string, role: string | null): void {
  currentScreen = screen || "unknown";
  currentRole = role ?? "signed-out";
}

// ── expo-updates bundle identity (guarded — absent in dev/web preview) ───────
function bundleIdentity(): { updateId: string; runtimeVersion: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Updates = require("expo-updates");
    return {
      updateId: typeof Updates?.updateId === "string" ? Updates.updateId : "",
      runtimeVersion: typeof Updates?.runtimeVersion === "string" ? Updates.runtimeVersion : "",
    };
  } catch {
    return { updateId: "", runtimeVersion: "" };
  }
}

// ── coalescing + budget state (module-level: one session, one budget) ────────
const lastSent = new Map<string, { at: number; suppressed: number }>();
/** Coalescing memory cap — a long session must not grow this unbounded. */
const MAX_DEDUPE_KEYS = 50;
let sessionSends = 0;
const queue: ClientErrorReport[] = [];
let flushing = false;

// ── disk persistence (guarded — fatal-crash delivery on the NEXT launch) ─────
// A fatal error usually kills the process before the fire-and-forget fetch
// completes, and the queue is memory-only — precisely the incident class this
// pipeline exists for would be lost. The queue is therefore mirrored to a
// small JSON file (expo-file-system legacy API; absent module degrades to
// memory-only) and restored + flushed on the next launch.
const PERSIST_FILE = "aivo-crash-queue.json";

function fileSystem(): {
  documentDirectory?: string | null;
  writeAsStringAsync: (path: string, content: string) => Promise<void>;
  readAsStringAsync: (path: string) => Promise<string>;
  deleteAsync: (path: string, opts?: { idempotent?: boolean }) => Promise<void>;
} | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const FS = require("expo-file-system/legacy");
    if (!FS?.documentDirectory || typeof FS.writeAsStringAsync !== "function") return null;
    return FS;
  } catch {
    return null; // module absent (web preview/tests) — memory-only reporter
  }
}

function persistQueue(): void {
  const FS = fileSystem();
  if (!FS) return;
  const path = `${FS.documentDirectory}${PERSIST_FILE}`;
  const write =
    queue.length === 0
      ? FS.deleteAsync(path, { idempotent: true })
      : FS.writeAsStringAsync(path, JSON.stringify(queue));
  void write.catch(() => {});
}

/**
 * Restore reports persisted by a previous session (typically the ones a fatal
 * crash prevented from sending) and try to deliver them. Each entry is
 * re-sanitized — the file is device-local, but the wire contract stays the
 * single gate. Called once from installGlobalErrorReporter.
 */
export async function restorePersistedReports(): Promise<void> {
  const FS = fileSystem();
  if (!FS) return;
  const path = `${FS.documentDirectory}${PERSIST_FILE}`;
  try {
    const raw = await FS.readAsStringAsync(path);
    await FS.deleteAsync(path, { idempotent: true }).catch(() => {});
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const entry of parsed.slice(0, MAX_QUEUE)) {
      const report = sanitizeClientErrorReport(entry);
      if (report && queue.length < MAX_QUEUE) queue.push(report);
    }
    if (queue.length > 0) void flush().catch(() => {});
  } catch {
    /* no persisted file, or unreadable — nothing to restore */
  }
}

function redactBracketedArrayFields(text: string): string {
  const fieldRe = /"?(?:strokes|inkStrokes|points|coordinates)"?\s*:\s*\[/gi;
  let out = "";
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = fieldRe.exec(text)) !== null) {
    out += text.slice(cursor, match.index);
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < text.length && depth > 0) {
      if (text[i] === "[") depth += 1;
      else if (text[i] === "]") depth -= 1;
      i += 1;
    }
    out += '"strokes":[redacted]';
    cursor = i;
    fieldRe.lastIndex = i;
  }
  return cursor === 0 ? text : out + text.slice(cursor);
}

/**
 * HW-AG1-4 (rule H1): Strip serialized stroke arrays, coordinate pairs, SVG
 * path strings, and base64 image data URIs before any crash report leaves the device.
 */
export function scrubHandwritingFromCrashText(text: string): string {
  if (!text) return text;
  return redactBracketedArrayFields(text)
    .replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, "[redacted-image]")
    .replace(/\{\s*"?x"?\s*:\s*-?\d+(?:\.\d+)?\s*,\s*"?y"?\s*:\s*-?\d+(?:\.\d+)?[^}]{0,256}\}/gi, "{redacted-point}")
    .replace(/\bM\s*-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?(?:\s+[LQCSTHVZ][\s\d.,-]{1,64}){1,128}/gi, "[redacted-path]");
}

function buildReport(
  error: unknown,
  opts: { scope: string; fatal: boolean; componentStack?: string | null },
): ClientErrorReport | null {
  const err = error instanceof Error ? error : new Error(String(error));
  // Lead with the JS stack (where it threw), then the component stack (which
  // mounted component's render) — the shared sanitizer truncates the total.
  const jsStack = typeof err.stack === "string" ? err.stack : "";
  const stack = opts.componentStack
    ? `${jsStack.split("\n").slice(0, 12).join("\n")}\ncomponentStack:${opts.componentStack}`
    : jsStack;
  return sanitizeClientErrorReport({
    name: err.name,
    message: scrubHandwritingFromCrashText(err.message),
    stack: scrubHandwritingFromCrashText(stack),
    scope: opts.scope,
    screen: currentScreen,
    role: currentRole,
    fatal: opts.fatal,
    platform: Platform.OS,
    osVersion: String(Platform.Version ?? ""),
    ...bundleIdentity(),
    occurredAt: new Date().toISOString(),
    count: 1,
  });
}

async function flush(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    while (queue.length > 0 && sessionSends < MAX_REPORTS_PER_SESSION) {
      // DEQUEUE BEFORE SENDING. Peek-then-shift had a race: reportError()
      // firing during the await could overflow-drop the head (the in-flight
      // report), and the post-await shift then removed a report that was
      // never sent. Holding the in-flight report outside the array means the
      // overflow drop can only ever discard a genuinely unsent oldest entry.
      const report = queue.shift()!;
      let res: Response;
      try {
        res = await fetch(apiUrl(REPORT_PATH), {
          method: "POST",
          // No authHeaders(): a bearer token here would let the server link
          // the report to a person, which the privacy declaration forbids.
          headers: { "content-type": "application/json", "x-aivo-surface": CLIENT_SURFACE },
          body: JSON.stringify(report),
        });
      } catch {
        queue.unshift(report); // offline — keep it for the next attempt
        return;
      }
      if (res.status === 429) {
        queue.unshift(report); // over budget server-side — retry later
        return;
      }
      // Any other completed response consumes session budget — success AND
      // server failure alike, so a broken server can't be hammered forever.
      // (A 4xx report is done: retrying malformed input forever is a bug.)
      sessionSends += 1;
    }
  } finally {
    flushing = false;
    persistQueue();
  }
}

/** Core capture path. Never throws — a crash reporter that crashes is worse
 *  than no crash reporter. */
export function reportError(
  error: unknown,
  opts: { scope: string; fatal?: boolean; componentStack?: string | null },
): void {
  try {
    const report = buildReport(error, {
      scope: opts.scope,
      fatal: opts.fatal === true,
      componentStack: opts.componentStack,
    });
    if (!report) return;
    const key = clientErrorKey(report);
    const seen = lastSent.get(key);
    const now = Date.now();
    if (seen && now - seen.at < DEDUPE_WINDOW_MS) {
      seen.suppressed += 1; // same error, same minute → count it, don't resend
      return;
    }
    report.count = 1 + (seen?.suppressed ?? 0);
    lastSent.delete(key); // re-insert so Map order tracks recency for eviction
    lastSent.set(key, { at: now, suppressed: 0 });
    if (lastSent.size > MAX_DEDUPE_KEYS) {
      const oldest = lastSent.keys().next().value;
      if (oldest !== undefined) lastSent.delete(oldest);
    }
    if (queue.length >= MAX_QUEUE) queue.shift(); // drop oldest, keep newest
    queue.push(report);
    persistQueue();
    void flush().catch(() => {});
  } catch {
    /* swallow — see docblock */
  }
}

/** ErrorBoundary hook: the boundary passes its scope ("root" or a screen id). */
export function reportBoundaryError(
  error: unknown,
  info: { componentStack?: string | null },
  scope: string,
): void {
  reportError(error, { scope, fatal: false, componentStack: info?.componentStack });
}

let globalInstalled = false;

/**
 * Wrap RN's global JS error handler. Errors outside render (event handlers,
 * async continuations) never reach a boundary — without this they vanish
 * entirely in release builds. The previous handler ALWAYS runs afterwards, so
 * dev redbox and the platform's fatal handling are exactly as before.
 */
export function installGlobalErrorReporter(): void {
  if (globalInstalled) return;
  try {
    const utils = (globalThis as { ErrorUtils?: unknown }).ErrorUtils as
      | {
          getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
          setGlobalHandler?: (fn: (error: unknown, isFatal?: boolean) => void) => void;
        }
      | undefined;
    if (!utils?.setGlobalHandler) return;
    const previous = utils.getGlobalHandler?.();
    utils.setGlobalHandler((error, isFatal) => {
      try {
        reportError(error, { scope: "global", fatal: isFatal === true });
      } catch {
        /* never interfere with the platform handler below */
      }
      previous?.(error, isFatal);
    });
    globalInstalled = true;
    // Deliver anything a previous session persisted but could not send —
    // typically the fatal crash that ended it.
    void restorePersistedReports().catch(() => {});
  } catch {
    /* ErrorUtils unavailable (web preview/tests) — reporter stays boundary-only */
  }
}

/** Test hook — reset module state between cases. */
export function _resetCrashReporter(): void {
  lastSent.clear();
  sessionSends = 0;
  queue.length = 0;
  flushing = false;
  currentScreen = "unknown";
  currentRole = "signed-out";
  globalInstalled = false;
}
