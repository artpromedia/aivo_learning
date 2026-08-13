/**
 * Tutor Agent Operations — pure, isomorphic view models + mappers.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP)
 * — the console renders ONLY signals tutor-svc's ops API actually serves;
 * missing signals render an em-dash with "not yet instrumented", never a
 * fabricated value.
 *
 * Wire source of truth: services/tutor-svc/src/routes/agentOps.ts
 *   GET /api/tutor/agent/ops/readiness            → adaptTutorOpsReadiness
 *   GET /api/tutor/agent/ops/:tutorKey/traces     → adaptTutorTraces
 *   GET /api/tutor/agent/ops/:tutorKey/traces/:id → adaptTutorTraceDetail
 *
 * Safe for client islands (no "server-only" poison). The server feed module
 * (./tutor-ops.ts) re-exports everything here.
 */

/**
 * Canonical tutor keys — mirrors TUTOR_KEYS in
 * packages/aivo-intelligence-contracts/src/vocabulary.ts (platform-admin
 * deliberately does not depend on the contracts package; the readiness
 * mapper trusts the SERVER's key list and this mirror is display-only).
 */
export const TUTOR_OPS_KEYS = [
  "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
  "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
] as const;
export type TutorOpsKey = (typeof TUTOR_OPS_KEYS)[number];

/** Display identity per tutor (name/emoji/subject from the product tutor
 *  registry, apps/web/src/lib/tutors.ts — static product facts, not signals). */
export const TUTOR_OPS_META: Record<TutorOpsKey, { name: string; emoji: string; subject: string }> = {
  nova: { name: "Nova", emoji: "🔢", subject: "Mathematics" },
  sage: { name: "Sage", emoji: "📚", subject: "English & Reading" },
  spark: { name: "Spark", emoji: "🔬", subject: "Science" },
  chrono: { name: "Chrono", emoji: "🏛️", subject: "History" },
  pixel: { name: "Pixel", emoji: "💻", subject: "Coding" },
  echo: { name: "Echo", emoji: "🗣️", subject: "Speech" },
  harmony: { name: "Harmony", emoji: "💜", subject: "Social-Emotional" },
  atlas: { name: "Atlas", emoji: "🌍", subject: "Geography" },
  cadence: { name: "Cadence", emoji: "🎵", subject: "Music" },
  vigor: { name: "Vigor", emoji: "🏃", subject: "PE & Health" },
  lingua: { name: "Lingua", emoji: "🌐", subject: "Languages" },
  forge: { name: "Forge", emoji: "⚙️", subject: "STEM" },
  compass: { name: "Compass", emoji: "🧭", subject: "Life Skills" },
  muse: { name: "Muse", emoji: "🎨", subject: "Creative Arts" },
};

export function tutorOpsMeta(key: string): { name: string; emoji: string; subject: string } {
  return (
    TUTOR_OPS_META[key as TutorOpsKey] ?? {
      name: key ? key[0].toUpperCase() + key.slice(1) : "Unknown",
      emoji: "•",
      subject: "—",
    }
  );
}

/**
 * Contract lifecycle vocabulary — mirrors TUTOR_AGENT_READINESS_STATES in
 * packages/aivo-intelligence-contracts/src/tutor-agent.ts (13 audit states).
 * Every state renders as ICON + WORD (never colour alone); the console keeps
 * a full legend. An unlisted wire value renders as itself with a neutral
 * "unrecognised" treatment — never coerced onto a known state.
 */
export const TUTOR_READINESS_STATES = [
  "absent",
  "declared_only",
  "implemented",
  "wired",
  "training_data_insufficient",
  "trained",
  "evaluated",
  "shadow",
  "canary",
  "production",
  "degraded",
  "disabled",
  "unsupported",
] as const;
export type TutorReadinessState = (typeof TUTOR_READINESS_STATES)[number];

export type TutorOpsTone = "ok" | "warn" | "danger" | "neutral" | "info" | "violet";

/** Word + tone per lifecycle state (icon lookup lives in the client island —
 *  lucide components cannot cross this isomorphic module cleanly). */
export const READINESS_STATE_META: Record<
  TutorReadinessState,
  { word: string; tone: TutorOpsTone; blurb: string }
> = {
  absent: { word: "Absent", tone: "neutral", blurb: "No implementation exists." },
  declared_only: { word: "Declared only", tone: "warn", blurb: "A flag/definition exists with no runtime backing." },
  implemented: { word: "Implemented", tone: "info", blurb: "Runtime code exists with tests, not yet wired end-to-end." },
  wired: { word: "Wired", tone: "info", blurb: "Full runtime path exists behind gates." },
  training_data_insufficient: { word: "Data insufficient", tone: "warn", blurb: "Wired, but the dataset slice is below its coverage floor." },
  trained: { word: "Trained", tone: "violet", blurb: "An AIVO artifact trained on an approved mixture exists, with a signed receipt." },
  evaluated: { word: "Evaluated", tone: "violet", blurb: "Passed its own scorecard against that artifact." },
  shadow: { word: "Shadow", tone: "info", blurb: "Deployment ladder: serving in shadow." },
  canary: { word: "Canary", tone: "info", blurb: "Deployment ladder: canary traffic." },
  production: { word: "Production", tone: "ok", blurb: "Deployment ladder: full production." },
  degraded: { word: "Degraded", tone: "warn", blurb: "Serving with reduced quality; reason codes required." },
  disabled: { word: "Disabled", tone: "danger", blurb: "Withheld by kill switch or failed certification." },
  unsupported: { word: "Unsupported", tone: "neutral", blurb: "The tutor does not advertise this scope." },
};

/* ------------------------------ Row models ----------------------------- */

export interface TutorOpsControl {
  paused: boolean;
  killSwitch: boolean;
  reason: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface TutorOpsGate {
  available: boolean;
  reasonCode: string;
  reason: string;
}

/** 7-day trace aggregates (agentOps.ts TutorOpsMetrics). `noTraffic` is the
 *  backend's explicit honest-zero marker, not an inference. */
export interface TutorOpsMetrics {
  turns: number;
  accepted: number;
  fallbackRate: number;
  invalidActionRate: number;
  avgLatencyMs: number;
  servingModes: Record<string, number>;
  noTraffic: boolean;
}

/** One row of the 14-tutor matrix — ONLY fields the readiness handler emits. */
export interface TutorOpsRow {
  tutorKey: string;
  name: string;
  emoji: string;
  subject: string;
  profileVersion: string;
  personaVersion: string;
  toolsetVersion: string;
  actionPolicyVersion: string;
  modelFamilyBinding: string;
  domainTools: string[];
  trainingDatasetManifestIds: string[];
  deploymentStage: string;
  rolloutPercent: number;
  readinessState: string;
  reasonCodes: string[];
  control: TutorOpsControl;
  gate: TutorOpsGate;
  metrics: TutorOpsMetrics;
}

export interface TutorOpsMatrix {
  generatedAt: string;
  windowDays: number;
  tutors: TutorOpsRow[];
}

/** Sanitised trace list row (list allowlist in agentOps.ts). */
export interface TutorTraceRow {
  id: string;
  seq: number;
  decision: string;
  rung: string;
  servingMode: string | null;
  fallbackReason: string | null;
  profileVersion: string | null;
  latencyMs: number;
  createdAt: string;
  actionKind: string | null;
}

/** Single-trace read: list allowlist + envelope-binding fields. */
export interface TutorTraceDetail extends TutorTraceRow {
  policyVersion: string | null;
  promptVersion: string | null;
  modelId: string | null;
  deploymentId: string | null;
  artifactDigest: string | null;
  correlationId: string | null;
}

/* ------------------------------- Mappers ------------------------------- */

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number => Number(v ?? 0);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

function adaptControl(raw: unknown): TutorOpsControl {
  const c = (raw ?? {}) as Record<string, unknown>;
  return {
    paused: c.paused === true,
    killSwitch: c.killSwitch === true,
    reason: str(c.reason),
    updatedBy: strOrNull(c.updatedBy),
    updatedAt: strOrNull(c.updatedAt),
  };
}

function adaptGate(raw: unknown): TutorOpsGate {
  const g = (raw ?? {}) as Record<string, unknown>;
  return {
    available: g.available === true,
    reasonCode: str(g.reasonCode, "unknown"),
    reason: str(g.reason),
  };
}

function adaptMetrics(raw: unknown): TutorOpsMetrics {
  const m = (raw ?? {}) as Record<string, unknown>;
  const modes: Record<string, number> = {};
  if (m.servingModes && typeof m.servingModes === "object") {
    for (const [k, v] of Object.entries(m.servingModes as Record<string, unknown>)) {
      modes[k] = num(v);
    }
  }
  return {
    turns: num(m.turns),
    accepted: num(m.accepted),
    fallbackRate: num(m.fallbackRate),
    invalidActionRate: num(m.invalidActionRate),
    avgLatencyMs: num(m.avgLatencyMs),
    servingModes: modes,
    noTraffic: m.note === "no_traffic",
  };
}

/**
 * Readiness matrix mapper. THROWS on an unrecognised wire document so the
 * source resolves to `unavailable` (adapter_error) — an empty-but-plausible
 * matrix would read as "no tutors, all fine", which is a lie.
 */
export function adaptTutorOpsReadiness(w: unknown): TutorOpsMatrix {
  const wire = w as { tutors?: unknown; generatedAt?: unknown; windowDays?: unknown } | null;
  if (!wire || !Array.isArray(wire.tutors)) {
    throw new Error("tutor-ops readiness wire shape unrecognized");
  }
  const tutors = wire.tutors.map((raw): TutorOpsRow => {
    const r = raw as Record<string, unknown>;
    if (typeof r.tutorKey !== "string" || typeof r.readinessState !== "string") {
      throw new Error("tutor-ops readiness row shape unrecognized");
    }
    const meta = tutorOpsMeta(r.tutorKey);
    return {
      tutorKey: r.tutorKey,
      name: meta.name,
      emoji: meta.emoji,
      subject: meta.subject,
      profileVersion: str(r.profileVersion, "—"),
      personaVersion: str(r.personaVersion, "—"),
      toolsetVersion: str(r.toolsetVersion, "—"),
      actionPolicyVersion: str(r.actionPolicyVersion, "—"),
      modelFamilyBinding: str(r.modelFamilyBinding, "—"),
      domainTools: strArr(r.domainTools),
      trainingDatasetManifestIds: strArr(r.trainingDatasetManifestIds),
      deploymentStage: str(r.deploymentStage, "—"),
      rolloutPercent: num(r.rolloutPercent),
      readinessState: r.readinessState,
      reasonCodes: strArr(r.reasonCodes),
      control: adaptControl(r.control),
      gate: adaptGate(r.gate),
      metrics: adaptMetrics(r.metrics),
    };
  });
  return {
    generatedAt: str(wire.generatedAt),
    windowDays: num(wire.windowDays),
    tutors,
  };
}

function adaptTraceRow(raw: unknown): TutorTraceRow {
  const r = raw as Record<string, unknown>;
  if (!r || typeof r.id === "undefined" || typeof r.decision === "undefined") {
    throw new Error("tutor-ops trace row shape unrecognized");
  }
  return {
    id: str(r.id),
    seq: num(r.seq),
    decision: str(r.decision),
    rung: str(r.rung, "—"),
    servingMode: strOrNull(r.servingMode),
    fallbackReason: strOrNull(r.fallbackReason),
    profileVersion: strOrNull(r.profileVersion),
    latencyMs: num(r.latencyMs),
    createdAt: str(r.createdAt),
    actionKind: strOrNull(r.actionKind),
  };
}

/** Traces list mapper ({ tutorKey, count, traces }). Throws on shape drift. */
export function adaptTutorTraces(w: unknown): TutorTraceRow[] {
  const wire = w as { traces?: unknown } | null;
  if (!wire || !Array.isArray(wire.traces)) {
    throw new Error("tutor-ops traces wire shape unrecognized");
  }
  return wire.traces.map(adaptTraceRow);
}

/** Single-trace mapper ({ tutorKey, trace }). Throws on shape drift. */
export function adaptTutorTraceDetail(w: unknown): TutorTraceDetail {
  const wire = w as { trace?: unknown } | null;
  if (!wire || wire.trace == null || typeof wire.trace !== "object") {
    throw new Error("tutor-ops trace detail wire shape unrecognized");
  }
  const r = wire.trace as Record<string, unknown>;
  return {
    ...adaptTraceRow(r),
    policyVersion: strOrNull(r.policyVersion),
    promptVersion: strOrNull(r.promptVersion),
    modelId: strOrNull(r.modelId),
    deploymentId: strOrNull(r.deploymentId),
    artifactDigest: strOrNull(r.artifactDigest),
    correlationId: strOrNull(r.correlationId),
  };
}

/* --------------------------- Derived helpers --------------------------- */

/**
 * Global status banner derived from the per-tutor control states. There is
 * NO runtime global shutdown in the backend — the banner only aggregates the
 * real per-tutor switches; the fleet-wide gate is env-controlled
 * (AIVO_FEATURE_TUTOR_AGENTIC_MODE) and the console says so in prose.
 */
export interface TutorOpsBanner {
  level: "ok" | "paused" | "killed";
  killed: string[];
  paused: string[];
}

export function deriveTutorOpsBanner(rows: TutorOpsRow[]): TutorOpsBanner {
  const killed = rows.filter((r) => r.control.killSwitch).map((r) => r.tutorKey);
  const paused = rows
    .filter((r) => r.control.paused && !r.control.killSwitch)
    .map((r) => r.tutorKey);
  return {
    level: killed.length > 0 ? "killed" : paused.length > 0 ? "paused" : "ok",
    killed,
    paused,
  };
}

/** Icon+word control-state chip inputs (never colour alone). */
export function controlStateOf(control: TutorOpsControl): {
  key: "active" | "paused" | "killed" | "paused_killed";
  word: string;
  tone: TutorOpsTone;
} {
  if (control.killSwitch && control.paused) {
    return { key: "paused_killed", word: "Killed + paused", tone: "danger" };
  }
  if (control.killSwitch) return { key: "killed", word: "Killed", tone: "danger" };
  if (control.paused) return { key: "paused", word: "Paused", tone: "warn" };
  return { key: "active", word: "No switch engaged", tone: "ok" };
}

/** The four real guarded actions — nothing else exists server-side. */
export const TUTOR_CONTROL_ACTIONS = ["pause", "resume", "kill", "restore"] as const;
export type TutorControlAction = (typeof TUTOR_CONTROL_ACTIONS)[number];

/** Client-side reason floor for control flips (server caps at 500 chars). */
export const CONTROL_REASON_MIN_CHARS = 8;

/** Typed-phrase arming for the two worst actions (design's 8-item confirm). */
export function typedPhraseFor(action: TutorControlAction, tutorName: string): string | null {
  if (action === "kill") return `DISABLE ${tutorName.toUpperCase()}`;
  if (action === "restore") return `RESTORE ${tutorName.toUpperCase()}`;
  return null;
}
