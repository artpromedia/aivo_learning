/**
 * Baseline & Generation health — PURE parsing/validation helpers (board 1i).
 *
 * Everything here is deterministic and unit-tested; the server module
 * (server.ts) feeds it real bytes. Nothing in this module fabricates a
 * number: absent input parses to absent output.
 */
import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// Prometheus text exposition parsing (@aivo/observability's /metrics format)
// ---------------------------------------------------------------------------

export interface MetricSample {
  labels: Record<string, string>;
  value: number;
}

export interface MetricFamily {
  name: string;
  samples: MetricSample[];
  total: number;
}

const SAMPLE_RE = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([+-]?[0-9.eE+-]+|NaN)\s*$/;

function parseLabels(raw: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  // label="value" pairs; values may contain escaped quotes.
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    out[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n").replace(/\\\\/g, "\\");
  }
  return out;
}

/** Parse Prometheus text format into metric families (comments/HELP/TYPE skipped). */
export function parsePrometheusText(text: string): Map<string, MetricFamily> {
  const families = new Map<string, MetricFamily>();
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const m = SAMPLE_RE.exec(trimmed);
    if (!m) continue;
    const value = Number(m[3]);
    if (!Number.isFinite(value)) continue;
    // Exact sample names — histogram sub-series (_bucket/_sum/_count) stay
    // distinct so counter totals are never double-counted.
    const name = m[1];
    const fam = families.get(name) ?? { name, samples: [], total: 0 };
    fam.samples.push({ labels: parseLabels(m[2]), value });
    fam.total += value;
    families.set(name, fam);
  }
  return families;
}

/** Metric-family prefixes that belong on the Baseline & Generation console
 *  (mirrors assessment-svc src/lib/metrics.ts + learning-svc lesson counters). */
const GENERATION_PREFIXES = [
  "assessment_",
  "baseline_",
  "lesson_",
  "generation_",
  "policy_",
  "requirement_",
  "canonical_",
];
/** http_* and process_* families are generic serving metrics — not this console's. */
const EXCLUDED_PREFIXES = ["http_", "process_", "nodejs_"];

export function pickGenerationFamilies(families: Map<string, MetricFamily>): MetricFamily[] {
  const picked: MetricFamily[] = [];
  for (const fam of families.values()) {
    if (EXCLUDED_PREFIXES.some((p) => fam.name.startsWith(p))) continue;
    if (GENERATION_PREFIXES.some((p) => fam.name.startsWith(p))) picked.push(fam);
  }
  return picked.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Distribution of a labelled counter family by one label key (e.g. the
 * source-mode split of lesson_source_served_total by `sourceMode`). Samples
 * missing the label key aggregate under "(unlabelled)".
 */
export function labelDistribution(family: MetricFamily, labelKey: string): Array<{ label: string; value: number }> {
  const byLabel = new Map<string, number>();
  for (const s of family.samples) {
    const key = s.labels[labelKey] ?? "(unlabelled)";
    byLabel.set(key, (byLabel.get(key) ?? 0) + s.value);
  }
  return [...byLabel.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

// ---------------------------------------------------------------------------
// Lesson Explainers (ADR 0017) — derived operational summary
// ---------------------------------------------------------------------------

export interface ExplainerOpsSummary {
  /** True iff the running learning-svc build exports explainer families. */
  present: boolean;
  /** lesson_explainer_serves_total sum (ready + retired_cell decisions). */
  serves: number;
  /** hits/(hits+misses) from the serve counter's cache label; null = no serves. */
  cacheHitRate: number | null;
  /** Serve decisions that hit a retired cell (asset pulled by review). */
  retiredCellServes: number;
  /** Typed composition failures (descriptor absent; lesson unaffected). */
  composeFailures: Array<{ label: string; value: number }>;
  /** Accepted engagement events by type. */
  playbackByEvent: Array<{ label: string; value: number }>;
  /** Accepted engagement events by surface (web/phone/tablet/pad). */
  playbackBySurface: Array<{ label: string; value: number }>;
}

/** True for the families the Lesson Explainers section derives from. */
export function isExplainerFamily(name: string): boolean {
  return name.startsWith("lesson_explainer_");
}

/**
 * Derive the Lesson Explainers section from the learning-svc metric
 * families. Pure and honest: absent families mean `present: false` — the
 * console says "not exported", it never renders an invented zero.
 */
export function pickExplainerSummary(families: Map<string, MetricFamily>): ExplainerOpsSummary {
  const serves = families.get("lesson_explainer_serves_total") ?? null;
  const failures = families.get("lesson_explainer_compose_failures_total") ?? null;
  const playback = families.get("lesson_explainer_playback_total") ?? null;
  const present = Boolean(serves || failures || playback);

  let hits = 0;
  let misses = 0;
  let retiredCellServes = 0;
  for (const s of serves?.samples ?? []) {
    if (s.labels.cache === "hit") hits += s.value;
    else if (s.labels.cache === "miss") misses += s.value;
    if (s.labels.outcome === "retired_cell") retiredCellServes += s.value;
  }

  return {
    present,
    serves: serves?.total ?? 0,
    cacheHitRate: hits + misses > 0 ? hits / (hits + misses) : null,
    retiredCellServes,
    composeFailures: failures ? labelDistribution(failures, "reason") : [],
    playbackByEvent: playback ? labelDistribution(playback, "event") : [],
    playbackBySurface: playback ? labelDistribution(playback, "surface") : [],
  };
}

// ---------------------------------------------------------------------------
// Sealed certification scorecards (ADR 0014 Decision 6)
// ---------------------------------------------------------------------------

export type ScorecardState =
  | { state: "not_configured" }
  | { state: "missing"; path: string }
  | { state: "invalid"; path: string; reason: string }
  | {
      state: "sealed";
      path: string;
      status: string | null;
      sealedAt: string | null;
      fields: Record<string, string>;
    };

/** Recursively key-sort a JSON value (the assessment scorecard's canonical form). */
function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/**
 * Validate a sealed scorecard document: JSON carrying a `sha256` self-hash
 * over the remaining body. Two canonical forms exist in the platform and
 * both are accepted:
 *   • recursively key-sorted JSON (assessment scorecards —
 *     scripts/ci/verify-assessment-scorecard.mjs), and
 *   • file-order JSON with sha256 appended last (agent-eval scorecards —
 *     scripts/agent-eval.mjs writeScorecard).
 * A file without a verifiable seal is reported invalid, never trusted.
 */
export function validateScorecard(path: string, raw: string | null): ScorecardState {
  if (raw == null) return { state: "missing", path };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "invalid", path, reason: "not valid JSON" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { state: "invalid", path, reason: "not a JSON object" };
  }
  const doc = parsed as Record<string, unknown>;
  const seal = doc.sha256;
  if (typeof seal !== "string" || !/^[0-9a-f]{64}$/.test(seal)) {
    return { state: "invalid", path, reason: "missing sha256 seal" };
  }
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) if (k !== "sha256") body[k] = v;
  const fileOrderDigest = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const sortedDigest = createHash("sha256").update(JSON.stringify(sortKeysDeep(body))).digest("hex");
  if (fileOrderDigest !== seal && sortedDigest !== seal) {
    return { state: "invalid", path, reason: "sha256 seal does not match the document body" };
  }
  const str = (k: string): string | null => (typeof doc[k] === "string" ? (doc[k] as string) : null);
  const fields: Record<string, string> = {};
  for (const k of [
    "schema",
    "model",
    "modelPolicyVersion",
    "boundModelPolicy",
    "promptVersion",
    "evaluatorVersion",
    "imageDigest",
    "codeSha",
    "runtimeImage",
  ]) {
    const v = str(k);
    if (v) fields[k] = v;
  }
  if (typeof doc.schemaVersion === "number") fields.schemaVersion = String(doc.schemaVersion);
  return {
    state: "sealed",
    path,
    status: str("status") ?? str("result"),
    sealedAt: str("sealedAt") ?? str("generatedAt") ?? str("timestamp"),
    fields,
  };
}
