import pino from "pino";
import { randomUUID } from "node:crypto";

export * from "./safe-logger.js";
export * from "./learning-traces.js";
export * from "./llm-traces.js";
export * from "./subject-brain-metrics.js";
export * from "./agent-metrics.js";
export * from "./health-check.js";
export * from "./role-context.js";
export * from "./safe-error-handler.js";
export * from "./log-error.js";
import { isErrorLike, scrubLogText, summarizeError } from "./log-error.js";

// ── Sensitive-key sanitisation ─────────────────────────────────────────────

const SENSITIVE_KEY_RE = /token|key|secret|password|credential|auth/i;

// Recipient-address key family. Matched on the whole key (not as a substring
// like SENSITIVE_KEY_RE) because "to" and "email" occur inside many harmless
// key names (total, emailEnabled).
const ADDRESS_KEY_RE =
  /^(to|to_?emails?|emails?|e_?mail_?address(es)?|recipients?|recipient_?emails?|cc|bcc)$/i;

const STROKE_ANSWER_KEY_RE =
  /^(strokes?|strokes_?json|payload_?json|points?|ink_?points|coordinates?|coords|expected_?answers?|correct_?answers?|answers?|typed_?answer|correct_?text|recognized_?expression|interpreted_?value|resolved_?answer)$/i;

/**
 * Recursively strips any key whose name matches the sensitive-key pattern
 * or one of the whole-key address, stroke, or answer families. The original
 * object is not mutated.
 *
 * Thrown values are reduced by `summarizeError` (class name, SQLSTATE,
 * constraint, literal-free statement, stack frames; never a drizzle query
 * error's `params` or a postgres.js error's `detail`), and a string that
 * embeds a drizzle "Failed query" message or an address is scrubbed
 * (`scrubLogText`), so `{ err }` and `{ err: err.message }` are both safe.
 */
export function sanitize<T>(data: T, depth = 0): T {
  if (typeof data === "string") return scrubLogText(data) as unknown as T;
  if (depth > 10 || data === null || typeof data !== "object") return data;
  if (isErrorLike(data)) return summarizeError(data) as unknown as T;
  if (Array.isArray(data)) {
    return data.map((v) => sanitize(v, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (
      SENSITIVE_KEY_RE.test(k) ||
      ADDRESS_KEY_RE.test(k) ||
      STROKE_ANSWER_KEY_RE.test(k)
    ) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = sanitize(v, depth + 1);
    }
  }
  return out as T;
}

// ── Logger factory ─────────────────────────────────────────────────────────

export interface Logger {
  // Preferred (new) signature: message first, optional structured data.
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
  debug(message: string, data?: Record<string, unknown>): void;
  // Backwards-compat overloads for pino-style callers (data first, optional msg)
  // and `logger.error(err, "msg")` shorthand. Internally normalised.
  info(data: Record<string, unknown>, message?: string): void;
  warn(data: Record<string, unknown>, message?: string): void;
  error(data: Record<string, unknown> | Error | unknown, message?: string): void;
  debug(data: Record<string, unknown>, message?: string): void;
  // Catch-all, so a Logger satisfies the `(obj: unknown, msg?: string) => void`
  // log surfaces that route helpers declare (they were given `req.log`).
  info(data: unknown, message?: string): void;
  warn(data: unknown, message?: string): void;
  error(data: unknown, message?: string): void;
  debug(data: unknown, message?: string): void;
}

export function createLogger(
  serviceName: string,
  context?: Record<string, unknown>,
  /** Where lines go; stdout when omitted. Tests pass a capture stream. */
  destination?: pino.DestinationStream,
): Logger {
  const options: pino.LoggerOptions = {
    name: serviceName,
    level: process.env.LOG_LEVEL || "info",
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    base: context ? sanitize({ service: serviceName, ...context }) : { service: serviceName },
  };
  const base = destination ? pino(options, destination) : pino(options);

  function normalise(a: unknown, b: unknown): { message: string; data: Record<string, unknown> } {
    if (typeof a === "string") {
      const data = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
      return { message: a, data };
    }
    // Legacy pino-style: first arg is the structured payload (or an Error).
    const message = typeof b === "string" ? b : "";
    let data: Record<string, unknown> = {};
    if (a instanceof Error) {
      // Never the raw message: a drizzle query error's message carries the
      // bound parameters. sanitize() reduces it (summarizeError).
      data = { err: a };
    } else if (a && typeof a === "object") {
      data = a as Record<string, unknown>;
    } else if (a !== undefined) {
      data = { value: a };
    }
    return { message, data };
  }

  function log(level: "info" | "warn" | "error" | "debug", a: unknown, b: unknown) {
    const { message, data } = normalise(a, b);
    base[level](sanitize(data), scrubLogText(message));
  }

  return {
    info: ((a: unknown, b?: unknown) => log("info", a, b)) as Logger["info"],
    warn: ((a: unknown, b?: unknown) => log("warn", a, b)) as Logger["warn"],
    error: ((a: unknown, b?: unknown) => log("error", a, b)) as Logger["error"],
    debug: ((a: unknown, b?: unknown) => log("debug", a, b)) as Logger["debug"],
  };
}

// ── Legacy createLogger compat (returns pino instance for existing consumers) ──
export { createLogger as createPinoLogger };
export type { Logger as PinoLogger };

// ── Metrics registry ───────────────────────────────────────────────────────

interface LabelSet {
  [label: string]: string;
}

export interface Counter {
  increment(value?: number, labelValues?: LabelSet): void;
}

export interface Histogram {
  record(value: number, labelValues?: LabelSet): void;
}

/** A value that is SET (not accumulated): a depth, a backlog, a level. */
export interface Gauge {
  set(value: number, labelValues?: LabelSet): void;
  /** Forget every label set (a full re-measurement replaces the last one). */
  reset(): void;
}

interface GaugeState {
  name: string;
  labels: string[];
  values: Map<string, number>;
}

interface CounterState {
  name: string;
  labels: string[];
  counts: Map<string, number>;
}

interface HistogramState {
  name: string;
  labels: string[];
  buckets: number[];
  bucketCounts: Map<string, number[]>;
  sums: Map<string, number>;
  counts: Map<string, number>;
}

const _counters: CounterState[] = [];
const _histograms: HistogramState[] = [];
const _gauges: GaugeState[] = [];

function labelKey(labelValues: LabelSet): string {
  return JSON.stringify(labelValues, Object.keys(labelValues).sort());
}

export function createCounter(name: string, labels: string[] = []): Counter {
  const state: CounterState = { name, labels, counts: new Map() };
  _counters.push(state);
  return {
    increment(value = 1, labelValues: LabelSet = {}) {
      const key = labelKey(labelValues);
      state.counts.set(key, (state.counts.get(key) ?? 0) + value);
    },
  };
}

export function createGauge(name: string, labels: string[] = []): Gauge {
  const state: GaugeState = { name, labels, values: new Map() };
  _gauges.push(state);
  return {
    set(value: number, labelValues: LabelSet = {}) {
      if (Number.isFinite(value)) state.values.set(labelKey(labelValues), value);
    },
    reset() {
      state.values.clear();
    },
  };
}

const DEFAULT_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

export function createHistogram(
  name: string,
  buckets: number[] = DEFAULT_BUCKETS,
  labels: string[] = [],
): Histogram {
  const state: HistogramState = {
    name,
    labels,
    buckets,
    bucketCounts: new Map(),
    sums: new Map(),
    counts: new Map(),
  };
  _histograms.push(state);
  return {
    record(value: number, labelValues: LabelSet = {}) {
      const key = labelKey(labelValues);
      const bc = state.bucketCounts.get(key) ?? new Array(state.buckets.length + 1).fill(0);
      for (let i = 0; i < state.buckets.length; i++) {
        if (value <= state.buckets[i]) bc[i] += 1;
      }
      bc[state.buckets.length] += 1; // +Inf bucket
      state.bucketCounts.set(key, bc);
      state.sums.set(key, (state.sums.get(key) ?? 0) + value);
      state.counts.set(key, (state.counts.get(key) ?? 0) + 1);
    },
  };
}

export function exportMetrics(): string {
  const lines: string[] = [];

  for (const c of _counters) {
    lines.push(`# TYPE ${c.name} counter`);
    for (const [labelsJson, val] of c.counts) {
      const lv = JSON.parse(labelsJson) as LabelSet;
      const labelStr = Object.entries(lv)
        .map(([k, v]) => `${k}="${v}"`)
        .join(",");
      lines.push(labelStr ? `${c.name}{${labelStr}} ${val}` : `${c.name} ${val}`);
    }
  }

  for (const h of _histograms) {
    lines.push(`# TYPE ${h.name} histogram`);
    for (const [labelsJson, bc] of h.bucketCounts) {
      const lv = JSON.parse(labelsJson) as LabelSet;
      const base = Object.entries(lv)
        .map(([k, v]) => `${k}="${v}"`)
        .join(",");
      h.buckets.forEach((b, i) => {
        const l = base ? `${base},le="${b}"` : `le="${b}"`;
        lines.push(`${h.name}_bucket{${l}} ${bc[i]}`);
      });
      const infL = base ? `${base},le="+Inf"` : `le="+Inf"`;
      lines.push(`${h.name}_bucket{${infL}} ${bc[h.buckets.length]}`);
      const suffix = base ? `{${base}}` : "";
      lines.push(`${h.name}_sum${suffix} ${h.sums.get(labelsJson) ?? 0}`);
      lines.push(`${h.name}_count${suffix} ${h.counts.get(labelsJson) ?? 0}`);
    }
  }

  for (const g of _gauges) {
    lines.push(`# TYPE ${g.name} gauge`);
    for (const [labelsJson, val] of g.values) {
      const lv = JSON.parse(labelsJson) as LabelSet;
      const labelStr = Object.entries(lv)
        .map(([k, v]) => `${k}="${v}"`)
        .join(",");
      lines.push(labelStr ? `${g.name}{${labelStr}} ${val}` : `${g.name} ${val}`);
    }
  }

  return lines.join("\n");
}

/** Reset all metric state (for tests only). */
export function _resetMetrics(): void {
  _counters.length = 0;
  _histograms.length = 0;
  _gauges.length = 0;
}

// ── Trace span helper ──────────────────────────────────────────────────────

export async function withSpan<T>(
  name: string,
  fn: () => Promise<T>,
  attributes: Record<string, string> = {},
): Promise<T> {
  const startMs = Date.now();
  let threw = false;
  try {
    return await fn();
  } catch (err) {
    threw = true;
    throw err;
  } finally {
    const durationMs = Date.now() - startMs;
    // Emit to stdout as a structured log line so it can be forwarded to an
    // OTel collector later without code changes.
    process.stdout.write(
      JSON.stringify({
        level: "trace",
        span: name,
        durationMs,
        threw,
        ...attributes,
        timestamp: new Date().toISOString(),
      }) + "\n",
    );
  }
}

// ── Request ID propagation (unchanged from original) ──────────────────────

export const REQUEST_ID_HEADER = "x-request-id";

export function generateRequestId(): string {
  return randomUUID();
}

export function registerRequestIdHook(app: any) {
  app.addHook("onRequest", async (req: any, reply: any) => {
    const incoming = req.headers[REQUEST_ID_HEADER];
    const id =
      typeof incoming === "string" && incoming.length > 0 && incoming.length <= 128
        ? incoming
        : generateRequestId();
    req.requestId = id;
    reply.header(REQUEST_ID_HEADER, id);
  });
}

export function propagateHeaders(
  req: any,
  extra: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = { ...extra };
  if (req?.requestId) out[REQUEST_ID_HEADER] = req.requestId;
  return out;
}

// ── Re-export Fastify plugin for convenience ───────────────────────────────
export { registerObservabilityPlugin } from "./fastify-plugin.js";
export { scrubSentryEvent, type ScrubbableSentryEvent } from "./sentry-scrub.js";
