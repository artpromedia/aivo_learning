/**
 * Serve modes & honest sourcing — PURE derivation helpers (platform lens of the
 * Adult & Admin Console design; ADR 0014 Decision 6).
 *
 * The design's core rule for this panel is that NOTHING here may invent a
 * healthy or zero state. Every function below turns REAL bytes (Prometheus
 * text already parsed by generation-health/parse, ai-svc's keyless readiness
 * JSON, learning-svc serve rows) into a typed reading, and absent input
 * produces an explicit "unknown" — never a default `authored_only`, never a
 * 0% fallback rate, never a green gateway.
 *
 * Deterministic and dependency-free so the whole panel's truth-telling is
 * unit-testable (see __tests__/serve-mode.test.ts).
 */
import { labelDistribution, type MetricFamily } from "@/lib/generation-health/parse";

// ---------------------------------------------------------------------------
// Serve mode vocabulary (mirrors learning-svc src/services/lesson-script-mode.ts)
// ---------------------------------------------------------------------------

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

/** The persisted contentSource union (lesson_sessions.content_source). */
export const CONTENT_SOURCES = [
  "generated",
  "generated_reviewed",
  "authored",
  "authored_fallback",
  "observational",
] as const;
export type ContentSource = (typeof CONTENT_SOURCES)[number];

export function isLessonScriptMode(v: unknown): v is LessonScriptMode {
  return typeof v === "string" && (LESSON_SCRIPT_MODES as readonly string[]).includes(v);
}

/** Badge tone for a mode. `null` (unknown) is deliberately NOT "ok". */
export function serveModeTone(mode: LessonScriptMode | null): "ok" | "warn" | "neutral" {
  if (mode === "llm_preferred") return "ok";
  if (mode === "llm_required") return "warn";
  if (mode === "authored_only") return "neutral";
  return "neutral";
}

// ---------------------------------------------------------------------------
// Which environment is this control plane actually bound to?
// ---------------------------------------------------------------------------

export interface EnvironmentIdentity {
  /** Environment name, or null when nothing in the runtime identifies it. */
  name: string | null;
  /** The env var / derivation that produced the name (shown as provenance). */
  source: string | null;
}

const NAMESPACE_HOST = /^[a-z0-9-]+\.([a-z0-9-]+)\.svc\.cluster\.local(?::\d+)?$/i;

/**
 * Identify the deployment environment from REAL runtime configuration.
 *
 * NODE_ENV is deliberately NOT a discriminator when it is "production": the
 * staging and production platform-admin pods both run NODE_ENV=production, so
 * trusting it would label staging "production" on a page whose whole point is
 * telling operators which environment they are about to roll back.
 *
 * The cluster-namespace derivation is the strongest real signal available: the
 * backend URLs this console is configured with name the namespace it talks to.
 */
export function resolveEnvironmentIdentity(
  env: Record<string, string | undefined>,
): EnvironmentIdentity {
  const direct: Array<[string, string | undefined]> = [
    ["AIVO_ENV", env.AIVO_ENV],
    ["ENV", env.ENV],
    ["DEPLOY_ENV", env.DEPLOY_ENV],
  ];
  for (const [source, raw] of direct) {
    const v = raw?.trim();
    if (v) return { name: v, source };
  }
  const sentry = env.SENTRY_ENVIRONMENT?.trim();
  if (sentry) {
    return { name: sentry.replace(/^platform-admin-/, ""), source: "SENTRY_ENVIRONMENT" };
  }
  for (const key of ["LEARNING_SVC_URL", "FAMILY_SVC_URL", "ADMIN_SVC_URL", "ASSESSMENT_SVC_URL", "IDENTITY_SVC_URL"]) {
    const raw = env[key]?.trim();
    if (!raw) continue;
    let host: string;
    try {
      host = new URL(raw).host;
    } catch {
      continue;
    }
    const ns = NAMESPACE_HOST.exec(host)?.[1];
    if (ns) return { name: ns, source: `${key} namespace` };
  }
  const node = env.NODE_ENV?.trim();
  if (node && node !== "production") return { name: node, source: "NODE_ENV" };
  return { name: null, source: null };
}

// ---------------------------------------------------------------------------
// What the running learning-svc actually served (real counters)
// ---------------------------------------------------------------------------

export interface SourceModeObservation {
  /** True iff the running build exports lesson_generation_total. */
  exported: boolean;
  /** Total committed serves counted since the learning-svc process started. */
  totalServes: number | null;
  /** Committed serves by persisted contentSource. */
  bySource: Array<{ label: string; value: number }>;
  /** authored_fallback serves within `totalServes` (null = family absent). */
  fallbackServes: number | null;
  /** Serves whose contentSource fell outside the closed union (producer bug). */
  unknownSourceServes: number;
}

/**
 * Committed-serve composition from `lesson_generation_total{source_mode,…}`.
 * Absent family → exported:false with NULL counts: "unknown", not "zero".
 */
export function observeSourceModes(families: MetricFamily[]): SourceModeObservation {
  const fam = families.find((f) => f.name === "lesson_generation_total") ?? null;
  if (!fam) {
    return { exported: false, totalServes: null, bySource: [], fallbackServes: null, unknownSourceServes: 0 };
  }
  const bySource = labelDistribution(fam, "source_mode");
  const valueOf = (label: string) => bySource.find((d) => d.label === label)?.value ?? 0;
  return {
    exported: true,
    totalServes: fam.total,
    bySource,
    fallbackServes: valueOf("authored_fallback"),
    unknownSourceServes: valueOf("unknown") + valueOf("(unlabelled)"),
  };
}

// ---------------------------------------------------------------------------
// Authored-fallback rate + typed-reason breakdown
// ---------------------------------------------------------------------------

export interface AuthoredFallbackSummary {
  /** True iff at least one of the two counter families is exported. */
  exported: boolean;
  /**
   * The window these numbers cover. Prometheus counters are cumulative from
   * process start; the control plane reads an instantaneous scrape, not a
   * range query, so it must NOT claim a 7-day window it did not measure.
   */
  window: "process_lifetime";
  fallbackServes: number | null;
  totalServes: number | null;
  /** Percentage 0..100, or null when the denominator is unknown/zero. */
  ratePct: number | null;
  /** Typed reasons from lesson_authored_fallback_total{reason}. */
  byReason: Array<{ label: string; value: number }>;
  /**
   * Fallback serves NOT accounted for by a typed reason. The design states
   * "every fallback carries its typed reason — silent fallback is a schema
   * violation". This console CHECKS that claim instead of printing it: a
   * positive number here is a real violation, and null means the check could
   * not run (one of the two families is missing).
   */
  untypedFallbacks: number | null;
  /** True when a reason sample carried no `reason` label at all. */
  hasUnlabelledReason: boolean;
}

export function summarizeAuthoredFallback(families: MetricFamily[]): AuthoredFallbackSummary {
  const observation = observeSourceModes(families);
  const reasonFam = families.find((f) => f.name === "lesson_authored_fallback_total") ?? null;
  const byReason = reasonFam ? labelDistribution(reasonFam, "reason") : [];
  const reasonTotal = reasonFam ? reasonFam.total : null;
  const total = observation.totalServes;
  const fallback = observation.fallbackServes;

  return {
    exported: observation.exported || reasonFam != null,
    window: "process_lifetime",
    fallbackServes: fallback,
    totalServes: total,
    ratePct: fallback != null && total != null && total > 0 ? (fallback / total) * 100 : null,
    byReason,
    untypedFallbacks:
      fallback != null && reasonTotal != null ? Math.max(0, fallback - reasonTotal) : null,
    hasUnlabelledReason: byReason.some((d) => d.label === "(unlabelled)"),
  };
}

// ---------------------------------------------------------------------------
// Model gateway health — keyless readiness, NEVER a live-call probe
// ---------------------------------------------------------------------------

export type GatewayHealth =
  | { state: "not_configured" }
  | { state: "unreachable"; detail: string }
  | {
      state: "read";
      /** ai-svc's own verdict ("ok" | "degraded"). */
      status: string;
      /** provider → key present. Values are booleans only; no key material. */
      providersConfigured: Array<{ provider: string; configured: boolean }>;
      keysPresent: number;
      modelPriority: string[];
      /** Models the safety circuit-breaker currently holds in lockout. */
      lockedOutModels: string[];
      /** AI_MOCK=1 — nothing generated by this pod is a real model response. */
      mockMode: boolean;
    };

/**
 * Parse ai-svc `GET /health/llm`. That endpoint is deliberately probe-free:
 * it reports configured provider keys, the model-priority list and the
 * moderation circuit-breaker's current lockouts WITHOUT spending a token on a
 * live call. This console reads it and adds nothing.
 */
export function parseGatewayHealth(raw: unknown): GatewayHealth {
  if (raw == null || typeof raw !== "object") {
    return { state: "unreachable", detail: "ai-svc returned no readable readiness document" };
  }
  const doc = raw as Record<string, unknown>;
  const providersRaw = doc.providersConfigured;
  const providersConfigured =
    providersRaw && typeof providersRaw === "object" && !Array.isArray(providersRaw)
      ? Object.entries(providersRaw as Record<string, unknown>).map(([provider, v]) => ({
          provider,
          configured: v === true,
        }))
      : [];
  const strings = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  return {
    state: "read",
    status: typeof doc.status === "string" ? doc.status : "unknown",
    providersConfigured,
    keysPresent: providersConfigured.filter((p) => p.configured).length,
    modelPriority: strings(doc.modelPriority),
    lockedOutModels: strings(doc.circuitBreakerDisabled),
    mockMode: doc.mockMode === true,
  };
}

/** Tile tone. Unknown/unreachable is amber — never a green "ok". */
export function gatewayTone(health: GatewayHealth): "ok" | "warn" | "danger" | "neutral" {
  if (health.state === "not_configured") return "neutral";
  if (health.state === "unreachable") return "warn";
  if (health.mockMode) return "warn";
  if (health.keysPresent === 0) return "danger";
  if (health.modelPriority.length > 0 && health.lockedOutModels.length >= health.modelPriority.length) {
    return "danger";
  }
  if (health.lockedOutModels.length > 0) return "warn";
  return health.status === "ok" ? "ok" : "warn";
}

// ---------------------------------------------------------------------------
// lesson.source_served — recent serve records
// ---------------------------------------------------------------------------

export interface ServeRecord {
  tutor: string | null;
  contentSource: string | null;
  generationMode: string | null;
  fallbackReason: string | null;
  servedAt: string | null;
}

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
};

/**
 * Normalise learning-svc serve rows. Every field stays nullable: a row that
 * does not carry a tutor/timestamp renders an em dash, never a filler value.
 * Rows are NOT invented and NOT reordered — the service owns "recent".
 */
export function normalizeServeRecords(wire: unknown): ServeRecord[] {
  const rows = Array.isArray(wire)
    ? wire
    : Array.isArray((wire as { serves?: unknown })?.serves)
      ? (wire as { serves: unknown[] }).serves
      : Array.isArray((wire as { items?: unknown })?.items)
        ? (wire as { items: unknown[] }).items
        : [];
  return rows
    .filter((r): r is Record<string, unknown> => r != null && typeof r === "object")
    .map((r) => ({
      tutor: str(r.tutorSlug) ?? str(r.tutor),
      contentSource: str(r.contentSource) ?? str(r.sourceMode),
      generationMode: str(r.generationMode) ?? str(r.mode),
      fallbackReason: str(r.fallbackReason),
      servedAt: str(r.servedAt) ?? str(r.startedAt) ?? str(r.occurredAt) ?? str(r.createdAt),
    }));
}

/**
 * A record whose contentSource is authored_fallback but carries no reason is
 * the schema violation the design names. Surfaced per row, not swallowed.
 */
export function isSilentFallback(record: ServeRecord): boolean {
  return record.contentSource === "authored_fallback" && !record.fallbackReason;
}

/**
 * The serve mode that was ACTUALLY in force, taken from the newest record that
 * carries a valid `generationMode` (learning-svc persists it per serve). This
 * is evidence, not configuration: if no record carries it, the answer is null.
 */
export function observedServeMode(records: ServeRecord[]): LessonScriptMode | null {
  for (const r of records) {
    if (isLessonScriptMode(r.generationMode)) return r.generationMode;
  }
  return null;
}

// ---------------------------------------------------------------------------
// The environment's effective serve mode, assembled from what is knowable
// ---------------------------------------------------------------------------

/** Kill-switch reading (AIVO_FEATURE_GENERATED_LESSONS, via admin-svc). */
export type KillSwitchReading =
  | { state: "unknown"; detail: string }
  | { state: "engaged"; source: string }
  | { state: "clear"; source: string };

export interface ServeModeRow {
  environment: EnvironmentIdentity;
  /** Mode evidenced by real serve records, or null when unevidenced. */
  mode: LessonScriptMode | null;
  /** How `mode` was established — rendered as provenance next to the badge. */
  modeSource: "serve_records" | null;
  /** Why the mode is unknown, when it is. */
  modeUnknownReason: string | null;
  killSwitch: KillSwitchReading;
  sourceModes: SourceModeObservation;
  /** Certification posture for generated lessons in this environment. */
  scorecard: { state: string; detail: string | null };
}

/**
 * Human-readable notes for the environment row — the design's `m.note`.
 * Built ONLY from readings that exist; an absent reading contributes an
 * explicit "unknown" note rather than being silently omitted.
 */
export function serveModeNotes(row: ServeModeRow): string[] {
  const notes: string[] = [];

  if (row.killSwitch.state === "engaged") {
    notes.push(
      `AIVO_FEATURE_GENERATED_LESSONS kill switch is engaged (${row.killSwitch.source}) — generation is forced off regardless of the mode value.`,
    );
  } else if (row.killSwitch.state === "clear") {
    notes.push(`Generation kill switch clear (${row.killSwitch.source}) — the mode governs.`);
  } else {
    notes.push(`Kill-switch state unknown — ${row.killSwitch.detail}`);
  }

  if (row.sourceModes.exported && row.sourceModes.totalServes != null) {
    const mix = row.sourceModes.bySource.map((d) => `${d.label} ${d.value}`).join(" · ");
    notes.push(
      row.sourceModes.totalServes === 0
        ? "No lesson serve has been committed since the learning-svc process started — the mix is empty, which is a measurement, not a mode."
        : `Committed serves since process start: ${mix}.`,
    );
  } else {
    notes.push(
      "learning-svc exports no lesson_generation_total family — the served mix is unknown, not zero.",
    );
  }

  if (row.sourceModes.unknownSourceServes > 0) {
    notes.push(
      `${row.sourceModes.unknownSourceServes} serve(s) carried a contentSource outside the closed union — a producer bug, not a mode.`,
    );
  }

  notes.push(
    row.scorecard.detail
      ? `Certification: ${row.scorecard.state} — ${row.scorecard.detail}`
      : `Certification: ${row.scorecard.state}.`,
  );

  return notes;
}
