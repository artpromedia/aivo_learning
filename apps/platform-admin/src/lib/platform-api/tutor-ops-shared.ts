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
  { word: string; tone: TutorOpsTone; blurb: string; labelKey: string; descKey: string }
> = {
  absent: { word: "Absent", tone: "neutral", blurb: "No implementation exists.", labelKey: "shared.readiness.absent.label", descKey: "shared.readiness.absent.description" },
  declared_only: { word: "Declared only", tone: "warn", blurb: "A flag/definition exists with no runtime backing.", labelKey: "shared.readiness.declared_only.label", descKey: "shared.readiness.declared_only.description" },
  implemented: { word: "Implemented", tone: "info", blurb: "Runtime code exists with tests, not yet wired end-to-end.", labelKey: "shared.readiness.implemented.label", descKey: "shared.readiness.implemented.description" },
  wired: { word: "Wired", tone: "info", blurb: "Full runtime path exists behind gates.", labelKey: "shared.readiness.wired.label", descKey: "shared.readiness.wired.description" },
  training_data_insufficient: { word: "Data insufficient", tone: "warn", blurb: "Wired, but the dataset slice is below its coverage floor.", labelKey: "shared.readiness.training_data_insufficient.label", descKey: "shared.readiness.training_data_insufficient.description" },
  trained: { word: "Trained", tone: "violet", blurb: "An AIVO artifact trained on an approved mixture exists, with a signed receipt.", labelKey: "shared.readiness.trained.label", descKey: "shared.readiness.trained.description" },
  evaluated: { word: "Evaluated", tone: "violet", blurb: "Passed its own scorecard against that artifact.", labelKey: "shared.readiness.evaluated.label", descKey: "shared.readiness.evaluated.description" },
  shadow: { word: "Shadow", tone: "info", blurb: "Deployment ladder: serving in shadow.", labelKey: "shared.readiness.shadow.label", descKey: "shared.readiness.shadow.description" },
  canary: { word: "Canary", tone: "info", blurb: "Deployment ladder: canary traffic.", labelKey: "shared.readiness.canary.label", descKey: "shared.readiness.canary.description" },
  production: { word: "Production", tone: "ok", blurb: "Deployment ladder: full production.", labelKey: "shared.readiness.production.label", descKey: "shared.readiness.production.description" },
  degraded: { word: "Degraded", tone: "warn", blurb: "Serving with reduced quality; reason codes required.", labelKey: "shared.readiness.degraded.label", descKey: "shared.readiness.degraded.description" },
  disabled: { word: "Disabled", tone: "danger", blurb: "Withheld by kill switch or failed certification.", labelKey: "shared.readiness.disabled.label", descKey: "shared.readiness.disabled.description" },
  unsupported: { word: "Unsupported", tone: "neutral", blurb: "The tutor does not advertise this scope.", labelKey: "shared.readiness.unsupported.label", descKey: "shared.readiness.unsupported.description" },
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
  /** 7-day p95 agent-turn latency. Null = the backend could not compute it
   *  (or an older backend never sent it) — renders as an honest em-dash. */
  p95LatencyMs: number | null;
  servingModes: Record<string, number>;
  noTraffic: boolean;
}

/**
 * Spec 5: the persisted per-tutor lifecycle row the runtime consumes.
 * `persisted:false` = no operator row exists — the profile registry's
 * compile-time state (echoed in stage/rolloutPercent) governs; the console
 * says "registry default" and never invents an operator decision.
 */
export interface TutorOpsLifecycle {
  persisted: boolean;
  stage: string;
  rolloutPercent: number;
  recertRequired: boolean;
  reason: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** Spec 5: one per-tool kill-switch row over the profile's domain toolset. */
export interface TutorOpsToolState {
  toolId: string;
  disabled: boolean;
  reason: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** A count signal that is either genuinely read or honestly unavailable —
 *  never a zero standing in for "could not read". */
export type TutorOpsCount =
  | { state: "ok"; count: number; basis?: string }
  | { state: "unavailable" };

/** Spec 5: operator incident record (tutor_agent_incidents row). */
export interface TutorOpsIncident {
  id: string;
  title: string;
  status: string;
  openedBy: string;
  openedAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  reason: string;
  traceIds: string[];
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
  /** Spec 5: the persisted lifecycle store (stage + rollout + recert hold). */
  lifecycle: TutorOpsLifecycle;
  /** Spec 5: per-tool kill states over the profile's domain toolset. */
  tools: TutorOpsToolState[];
  /** Spec 5: live open agent-session count (persisted store, labelled basis). */
  activeSessions: TutorOpsCount;
  /** Spec 5: open incident count. */
  openIncidents: TutorOpsCount;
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
    // Absent (older backend) or null both mean "not computed" — never 0.
    p95LatencyMs: m.p95LatencyMs == null ? null : num(m.p95LatencyMs),
    servingModes: modes,
    noTraffic: m.note === "no_traffic",
  };
}

/** Spec 5: lifecycle block. An absent block (older backend) is exactly the
 *  "no persisted row" state — registry values shown, persisted:false. */
function adaptLifecycle(raw: unknown, fallback: { stage: string; rolloutPercent: number }): TutorOpsLifecycle {
  const l = (raw ?? {}) as Record<string, unknown>;
  if (raw == null || l.persisted !== true) {
    return {
      persisted: false,
      stage: typeof l.stage === "string" ? l.stage : fallback.stage,
      rolloutPercent: l.rolloutPercent == null ? fallback.rolloutPercent : num(l.rolloutPercent),
      recertRequired: l.recertRequired === true,
      reason: "",
      updatedBy: null,
      updatedAt: null,
    };
  }
  return {
    persisted: true,
    stage: str(l.stage),
    rolloutPercent: num(l.rolloutPercent),
    recertRequired: l.recertRequired === true,
    reason: str(l.reason),
    updatedBy: strOrNull(l.updatedBy),
    updatedAt: strOrNull(l.updatedAt),
  };
}

function adaptTools(raw: unknown): TutorOpsToolState[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((t) => {
    const r = (t ?? {}) as Record<string, unknown>;
    return {
      toolId: str(r.toolId),
      disabled: r.disabled === true,
      reason: str(r.reason),
      updatedBy: strOrNull(r.updatedBy),
      updatedAt: strOrNull(r.updatedAt),
    };
  });
}

/** A count that is real or honestly unavailable. Absent (older backend) =
 *  unavailable — an em-dash, never a zero. */
function adaptCount(raw: unknown): TutorOpsCount {
  const c = (raw ?? {}) as Record<string, unknown>;
  if (raw == null || c.state !== "ok") return { state: "unavailable" };
  return {
    state: "ok",
    count: num(c.count),
    ...(typeof c.basis === "string" && c.basis ? { basis: c.basis } : {}),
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
      lifecycle: adaptLifecycle(r.lifecycle, {
        stage: r.readinessState,
        rolloutPercent: num(r.rolloutPercent),
      }),
      tools: adaptTools(r.tools),
      activeSessions: adaptCount(r.activeSessions),
      openIncidents: adaptCount(r.openIncidents),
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

/** Incidents list mapper ({ tutorKey, count, incidents }). Throws on drift. */
export function adaptTutorOpsIncidents(w: unknown): TutorOpsIncident[] {
  const wire = w as { incidents?: unknown } | null;
  if (!wire || !Array.isArray(wire.incidents)) {
    throw new Error("tutor-ops incidents wire shape unrecognized");
  }
  return wire.incidents.map((raw): TutorOpsIncident => {
    const r = raw as Record<string, unknown>;
    if (typeof r.id === "undefined" || typeof r.status === "undefined") {
      throw new Error("tutor-ops incident row shape unrecognized");
    }
    return {
      id: str(r.id),
      title: str(r.title),
      status: str(r.status),
      openedBy: str(r.openedBy),
      openedAt: str(r.openedAt),
      resolvedBy: strOrNull(r.resolvedBy),
      resolvedAt: strOrNull(r.resolvedAt),
      reason: str(r.reason),
      traceIds: strArr(r.traceIds),
    };
  });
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
  labelKey: string;
  tone: TutorOpsTone;
} {
  if (control.killSwitch && control.paused) {
    return { key: "paused_killed", labelKey: "shared.control.paused_killed", word: "Killed + paused", tone: "danger" };
  }
  if (control.killSwitch) return { key: "killed", labelKey: "shared.control.killed", word: "Killed", tone: "danger" };
  if (control.paused) return { key: "paused", labelKey: "shared.control.paused", word: "Paused", tone: "warn" };
  return { key: "active", labelKey: "shared.control.active", word: "No switch engaged", tone: "ok" };
}

/** The switch-flip guarded actions (tutor_agent_controls flips). */
export const TUTOR_CONTROL_ACTIONS = ["pause", "resume", "kill", "restore"] as const;
export type TutorControlAction = (typeof TUTOR_CONTROL_ACTIONS)[number];

/** Spec 5: the stage/rollout guarded actions (tutor_agent_lifecycle). */
export const TUTOR_STAGE_ACTIONS = [
  "enable_shadow",
  "start_canary",
  "raise_traffic",
  "lower_traffic",
  "rollback_profile",
] as const;
export type TutorStageAction = (typeof TUTOR_STAGE_ACTIONS)[number];

export type TutorGuardedAction =
  | TutorControlAction
  | TutorStageAction
  | "disable_tool"
  | "enable_tool"
  | "mark_incident"
  | "resolve_incident"
  | "require_recert"
  | "clear_recert";

/**
 * Spec 5 enablement map — a DISPLAY mirror of the server's enforcing copy
 * (tutor-svc agentOps.ts STAGE_ACTIONS), in the CONTRACT stage vocabulary.
 * The server re-checks every call; this map only dims buttons and names the
 * blocking rule.
 */
export const STAGE_ACTION_ENABLEMENT: Record<
  TutorStageAction,
  { from: readonly string[]; advance: boolean; labelKey: string }
> = {
  enable_shadow: { from: ["trained", "evaluated"], advance: true, labelKey: "actions.enable_shadow" },
  start_canary: { from: ["shadow"], advance: true, labelKey: "actions.start_canary" },
  raise_traffic: { from: ["canary", "production"], advance: true, labelKey: "actions.raise_traffic" },
  lower_traffic: {
    from: ["canary", "production", "degraded"],
    advance: false,
    labelKey: "actions.lower_traffic",
  },
  rollback_profile: {
    from: ["shadow", "canary", "production", "degraded"],
    advance: false,
    labelKey: "actions.rollback_profile",
  },
};

/**
 * Why a stage action is currently blocked (button dims with this rule
 * named), or null when the server map would allow it. Mirrors the server's
 * order: stage rule first, then the recert hold on advances.
 */
export function stageActionBlockReason(
  action: TutorStageAction,
  lifecycle: TutorOpsLifecycle,
): { key: string; values?: Record<string, string> } | null {
  const spec = STAGE_ACTION_ENABLEMENT[action];
  if (!spec.from.includes(lifecycle.stage)) {
    return { key: "shared.blockedStage", values: { stages: spec.from.join(" / "), stage: lifecycle.stage } };
  }
  if (spec.advance && lifecycle.recertRequired) return { key: "shared.blockedRecert" };
  return null;
}

/**
 * The HIGH_RISK_OPERATIONS key (packages/security platform.ts) the step-up
 * exchange needs for a guarded action, or null for actions the backend does
 * NOT step-up guard (pause/resume soft stops, incidents, recert — those are
 * role-gated; recert clearance is second-approver-gated instead).
 */
export function stepUpOperationKeyFor(
  action: TutorGuardedAction,
): "tutor_agent.kill" | "tutor_agent.stage.write" | "tutor_agent.tool.kill" | null {
  if (action === "kill" || action === "restore") return "tutor_agent.kill";
  if ((TUTOR_STAGE_ACTIONS as readonly string[]).includes(action)) return "tutor_agent.stage.write";
  if (action === "disable_tool" || action === "enable_tool") return "tutor_agent.tool.kill";
  return null;
}

/** Actions the backend guards with a step-up token (HIGH_RISK_OPERATIONS
 *  tutor_agent.*): kill-class switch flips, stage/rollout mutations, and
 *  per-tool kills. Pause/resume/incidents/recert are role-gated only. */
export function actionRequiresStepUp(action: TutorGuardedAction): boolean {
  return stepUpOperationKeyFor(action) !== null;
}

/**
 * Spec-5 display names ↔ persisted CONTRACT vocabulary. The contract
 * (TUTOR_AGENT_READINESS_STATES) is frozen — the store persists ITS words;
 * this legend maps the design's 11 names onto them for operators reading
 * the spec next to the console.
 */
export const SPEC5_STAGE_LEGEND: ReadonlyArray<{ spec: string; contract: string; descKey?: string }> = [
  { spec: "configured", contract: "wired" },
  { spec: "tool_incomplete", contract: "declared_only / implemented" },
  { spec: "data_insufficient", contract: "training_data_insufficient" },
  { spec: "trained", contract: "trained / evaluated" },
  { spec: "eval_failed", contract: "disabled", descKey: "shared.legend.eval_failed" },
  { spec: "shadow", contract: "shadow" },
  { spec: "canary", contract: "canary" },
  { spec: "production", contract: "production" },
  { spec: "degraded", contract: "degraded" },
  { spec: "disabled", contract: "disabled" },
  {
    spec: "fallback_only",
    contract: "disabled",
    descKey: "shared.legend.fallback_only",
  },
];

/** Client-side reason floor for control flips (server enforces the same 8). */
export const CONTROL_REASON_MIN_CHARS = 8;

/** Typed-phrase arming for the worst actions (design's 8-item confirm). */
export function typedPhraseFor(action: TutorGuardedAction, tutorName: string): string | null {
  if (action === "kill") return `DISABLE ${tutorName.toUpperCase()}`;
  if (action === "restore") return `RESTORE ${tutorName.toUpperCase()}`;
  if (action === "rollback_profile") return `ROLLBACK ${tutorName.toUpperCase()}`;
  return null;
}

export function tutorSubjectKey(key: string): string | null {
  return Object.prototype.hasOwnProperty.call(TUTOR_OPS_META, key) ? `shared.subjects.${key}` : null;
}
