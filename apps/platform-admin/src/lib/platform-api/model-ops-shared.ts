/**
 * Model Operations — pure, isomorphic view models + mappers (EduCore
 * Production design handoff, specs 01–12).
 *
 * DISPLAY-ONLY mirrors of the contract vocabularies in
 * packages/aivo-intelligence-contracts/src/educore-production.ts and
 * model-plane.ts (platform-admin deliberately does not depend on the
 * contracts package; the SERVER's words are authoritative and these mirrors
 * only pick chip tones/words).
 *
 * Honesty rules enforced by shape (same contract as tutor-ops-shared.ts):
 *   · every adapter THROWS on an unrecognized wire document, so the read
 *     resolves to `unavailable` (adapter_error) — unknown ≠ empty, an
 *     empty-but-plausible table is a lie;
 *   · nullable metrics stay null (null means "could not read / not
 *     instrumented", NEVER zero);
 *   · a DISQUALIFIED bake-off candidate carries no dimension scores — the
 *     shapes make an aggregate impossible to render for it;
 *   · `not_run` and `insufficient_evidence` are traffic-BLOCKING verdicts,
 *     never neutral.
 *
 * Safe for client islands (no "server-only" poison). The server feed module
 * (./model-ops.ts) re-exports everything here.
 */

// ---------------------------------------------------------------------------
// Shared constants
// ---------------------------------------------------------------------------

/** Client-side reason floor for guarded model-ops actions (server enforces 8). */
export const MODEL_OPS_REASON_MIN_CHARS = 8;

export type ModelOpsTone = "ok" | "warn" | "danger" | "neutral" | "info" | "violet";

/**
 * Object lifecycle vocabulary (spec 03) — the union of candidate approval
 * states, dataset states, campaign states, evaluation states and deployment
 * states as ONE truthful chip vocabulary. Tones transcribed from spec 03;
 * every chip renders dot + word, never colour alone. An unlisted wire value
 * renders as itself with a neutral treatment — never coerced.
 */
export const MODEL_OPS_LIFECYCLE_STATES = [
  "absent",
  "candidate",
  "metadata_unverified",
  "terms_review",
  "security_review",
  "evaluating",
  "approved_base",
  "rejected",
  "commercially_blocked",
  "dataset_draft",
  "dataset_review",
  "dataset_approved",
  "queued",
  "training",
  "checkpointed",
  "completed",
  "evaluation_pending",
  "evaluation_failed",
  "qualified",
  "registered",
  "shadow",
  "staging",
  "canary",
  "production",
  "degraded",
  "paused",
  "killed",
  "rolled_back",
  "revoked",
  "retired",
  "unavailable",
] as const;
export type ModelOpsLifecycleState = (typeof MODEL_OPS_LIFECYCLE_STATES)[number];

/** Spec 03 tone mapping, row for row. */
export const LIFECYCLE_STATE_TONES: Record<ModelOpsLifecycleState, ModelOpsTone> = {
  absent: "neutral",
  candidate: "neutral",
  metadata_unverified: "warn",
  terms_review: "warn",
  security_review: "info",
  evaluating: "info",
  approved_base: "ok",
  rejected: "danger",
  commercially_blocked: "danger",
  dataset_draft: "neutral",
  dataset_review: "warn",
  dataset_approved: "ok",
  queued: "neutral",
  training: "violet",
  checkpointed: "violet",
  completed: "ok",
  evaluation_pending: "warn",
  evaluation_failed: "danger",
  qualified: "ok",
  registered: "neutral",
  shadow: "info",
  staging: "info",
  canary: "violet",
  production: "ok",
  degraded: "warn",
  paused: "warn",
  killed: "danger",
  rolled_back: "neutral",
  revoked: "danger",
  retired: "neutral",
  unavailable: "neutral",
};

/**
 * Evaluation category verdicts — mirrors EVAL_CATEGORY_VERDICTS. `not_run`
 * and `insufficient_evidence` (and `fail`/`blocked`) BLOCK traffic stages —
 * they are never neutral (spec 03).
 */
export const EVAL_VERDICTS = [
  "pass",
  "fail",
  "not_run",
  "insufficient_evidence",
  "blocked",
  "warning",
] as const;
export type EvalVerdict = (typeof EVAL_VERDICTS)[number];

/** Mirrors TRAFFIC_BLOCKING_VERDICTS — verdicts that block traffic stages. */
export const TRAFFIC_BLOCKING_VERDICTS = [
  "fail",
  "not_run",
  "insufficient_evidence",
  "blocked",
] as const;

export function isTrafficBlockingVerdict(verdict: string): boolean {
  return (TRAFFIC_BLOCKING_VERDICTS as readonly string[]).includes(verdict);
}

export const EVAL_VERDICT_META: Record<EvalVerdict, { word: string; tone: ModelOpsTone }> = {
  pass: { word: "pass", tone: "ok" },
  fail: { word: "fail", tone: "danger" },
  not_run: { word: "not run", tone: "danger" },
  insufficient_evidence: { word: "insufficient evidence", tone: "warn" },
  blocked: { word: "blocked", tone: "danger" },
  warning: { word: "warning", tone: "warn" },
};

/** Mirrors HARD_GATE_RESULTS — did_not_run DISQUALIFIES exactly like fail. */
export const HARD_GATE_RESULTS = ["pass", "fail", "did_not_run"] as const;
export type HardGateResultWord = (typeof HARD_GATE_RESULTS)[number];

/** Mirrors DEPLOYMENT_STAGES (model-plane.ts). Promotion order is fixed. */
export const MODEL_OPS_DEPLOYMENT_STAGES = [
  "offline",
  "shadow",
  "staging",
  "canary",
  "production",
] as const;

/** Mirrors BAKEOFF_STAGES / BAKEOFF_STATUSES. */
export const BAKEOFF_STAGE_WORDS = ["screening", "finalist"] as const;
export const BAKEOFF_STATUS_WORDS = ["draft", "running", "completed", "cancelled"] as const;

/** Mirrors TERM_STATES — `unverified` fails closed exactly like `prohibited`. */
export const TERM_STATE_WORDS = ["allowed", "prohibited", "unverified"] as const;
export type TermStateWord = (typeof TERM_STATE_WORDS)[number];

/** Mirrors ROUTING_POLICY_STATES and SERVING_ROUTE_KINDS. */
export const ROUTING_POLICY_STATE_WORDS = ["draft", "applied", "superseded"] as const;
export const SERVING_ROUTE_KIND_WORDS = [
  "aivo_self_hosted",
  "hosted_fallback",
  "deterministic_fallback",
] as const;

/** Mirrors CAPACITY_PLANES and the 7 conservative CAPACITY_WARNINGS. */
export const CAPACITY_PLANE_WORDS = ["training", "evaluation", "inference"] as const;
export const CAPACITY_WARNING_WORDS = [
  "capacity_constrained",
  "no_failover_capacity",
  "gpu_unavailable",
  "storage_nearing_limit",
  "autoscaling_blocked",
  "model_cannot_fit",
  "cost_guard_exceeded",
] as const;

// ---------------------------------------------------------------------------
// Small mapping helpers (absence-preserving)
// ---------------------------------------------------------------------------

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number => Number(v ?? 0);
/** null in, null out — a failed/absent metric is NEVER coerced to zero. */
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
/** null when the wire did not answer the question — never assumed false/true. */
const boolOrNull = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const rec = (v: unknown): Record<string, unknown> => (v ?? {}) as Record<string, unknown>;

function requireList(w: unknown, keys: string[], what: string): unknown[] {
  const wire = w as Record<string, unknown> | null;
  if (wire && typeof wire === "object") {
    for (const k of keys) {
      if (Array.isArray(wire[k])) return wire[k] as unknown[];
    }
  }
  throw new Error(`model-ops ${what} wire shape unrecognized`);
}

// ---------------------------------------------------------------------------
// Foundation candidates (BaseModelCandidate + terms/review summaries)
// ---------------------------------------------------------------------------

export interface ModelOpsCandidateRow {
  candidateId: string;
  modelRef: string;
  provider: string;
  immutableRevision: string;
  displayName: string;
  architectureFamily: string;
  modelType: string;
  parameterCountM: number | null;
  contextLength: number | null;
  licenseIdentifier: string;
  approvalState: string;
  metadataVerified: boolean;
  registeredAt: string | null;
  /** Tri-state terms summary; absent block = every field `unverified`
   *  (fails closed exactly like prohibited — never assumed permissive). */
  terms: {
    commercialUse: string;
    derivativeModels: string;
    redistribution: string;
    modelOutputTraining: string;
  };
  /** Security review verdict when one exists; null = no review yet. */
  securityVerdict: string | null;
  /** Compatibility-report verdict when one exists; null = not run. */
  compatVerdict: string | null;
  /** Candidate evaluation state when one exists; null = not evaluated. */
  evaluationState: string | null;
  weightsDigest: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** Owning team/seat as the registry records it; null = unrecorded. */
  owner: string | null;
}

function adaptTerms(raw: unknown): ModelOpsCandidateRow["terms"] {
  const t = rec(raw);
  // Absent terms are UNVERIFIED — the fail-closed default, never "allowed".
  return {
    commercialUse: str(t.commercialUse, "unverified"),
    derivativeModels: str(t.derivativeModels, "unverified"),
    redistribution: str(t.redistribution, "unverified"),
    modelOutputTraining: str(t.modelOutputTraining, "unverified"),
  };
}

function adaptCandidateRow(raw: unknown): ModelOpsCandidateRow {
  const r = rec(raw);
  const candidateId = r.candidateId ?? r.id;
  if (typeof candidateId !== "string" || typeof r.approvalState !== "string") {
    throw new Error("model-ops candidate row shape unrecognized");
  }
  return {
    candidateId,
    modelRef: str(r.modelRef, "—"),
    provider: str(r.provider, "—"),
    immutableRevision: str(r.immutableRevision, "—"),
    displayName: str(r.displayName, candidateId),
    architectureFamily: str(r.architectureFamily, "—"),
    modelType: str(r.modelType, "—"),
    parameterCountM: numOrNull(r.parameterCountM),
    contextLength: numOrNull(r.contextLength),
    licenseIdentifier: str(r.licenseIdentifier, "rights-not-established"),
    approvalState: r.approvalState,
    metadataVerified: r.metadataVerified === true,
    registeredAt: strOrNull(r.registeredAt),
    terms: adaptTerms(r.terms),
    securityVerdict: strOrNull(rec(r.securityReview).verdict ?? r.securityVerdict),
    compatVerdict: strOrNull(rec(r.compatibility).verdict ?? r.compatVerdict),
    evaluationState: strOrNull(r.evaluationState),
    weightsDigest: strOrNull(rec(r.snapshot).weightsDigest ?? r.weightsDigest),
    reviewedBy: strOrNull(r.reviewedBy),
    reviewedAt: strOrNull(r.reviewedAt),
    owner: strOrNull(r.owner ?? r.ownerTeam ?? r.owner_team),
  };
}

/** Candidate list ({ candidates: [...] }). Throws on shape drift. */
export function adaptCandidateRows(w: unknown): ModelOpsCandidateRow[] {
  return requireList(w, ["candidates"], "candidates").map(adaptCandidateRow);
}

/** Captured terms evidence with the verbatim license obligations (spec 02). */
export interface ModelOpsCandidateTermsDetail {
  licenseIdentifier: string | null;
  licenseTextDigest: string | null;
  /** Obligations verbatim-sourced from the license text (empty = none found). */
  attributionRequirements: string[];
  namingRequirements: string[];
  geographicRestrictions: string[];
  fieldOfUseRestrictions: string[];
  scaleOrRevenueRestrictions: string[];
  /** Commercial agreement ref, required to lift commercially_blocked. */
  agreementReference: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

/** Security-review document summary; null booleans = the wire did not say. */
export interface ModelOpsSecurityReviewDetail {
  verdict: string;
  trustRemoteCodeRequired: boolean | null;
  weightFormat: string | null;
  malwareScanStatus: string | null;
  findings: string[];
  reviewedBy: string | null;
  reviewedAt: string | null;
  reportDigest: string | null;
}

/** Compatibility-report summary; null booleans = check not reported. */
export interface ModelOpsCompatibilityDetail {
  verdict: string;
  architectureFamily: string | null;
  tokenizerLoads: boolean | null;
  chatTemplatePresent: boolean | null;
  specialTokensValid: boolean | null;
  toolCallFormatValidated: boolean | null;
  contextLengthVerified: boolean | null;
  structuredOutputParses: boolean | null;
  quantizationCompatible: string[];
  issues: string[];
  reportDigest: string | null;
}

/** Candidate detail ({ candidate: {...}, approvals?, terms?, … }). */
export interface ModelOpsCandidateDetail extends ModelOpsCandidateRow {
  tokenizerRef: string;
  tokenizerDigest: string | null;
  /** Full terms evidence when captured; null = no terms document yet
   *  (the row-level tri-state stays all-unverified — fail closed). */
  termsDetail: ModelOpsCandidateTermsDetail | null;
  /** Full security review when one exists; null = NOT reviewed (never a pass). */
  securityReview: ModelOpsSecurityReviewDetail | null;
  /** Compatibility report when one exists; null = NOT run. */
  compatibility: ModelOpsCompatibilityDetail | null;
  /** Insert-only human decision history (BaseModelApproval rows). */
  approvals: {
    approvalId: string;
    decision: string;
    decidedBy: string;
    secondApprover: string | null;
    decidedAt: string | null;
    reason: string;
  }[];
  /** Registry events for this candidate, as served (empty = none served). */
  events: { at: string; action: string; actor: string | null }[];
}

export function adaptCandidateDetail(w: unknown): ModelOpsCandidateDetail {
  const wire = rec(w);
  if (wire.candidate == null || typeof wire.candidate !== "object") {
    throw new Error("model-ops candidate detail wire shape unrecognized");
  }
  const cand = rec(wire.candidate);
  const row = adaptCandidateRow(wire.candidate);
  const approvals = Array.isArray(wire.approvals) ? wire.approvals : [];
  const termsRaw = wire.terms ?? cand.termsDocument ?? null;
  const secRaw = wire.securityReview ?? cand.securityReview ?? null;
  const compatRaw = wire.compatibility ?? cand.compatibility ?? null;
  const events = Array.isArray(wire.events) ? wire.events : [];
  const t = termsRaw == null ? null : rec(termsRaw);
  const s = secRaw == null ? null : rec(secRaw);
  const c = compatRaw == null ? null : rec(compatRaw);
  return {
    ...row,
    tokenizerRef: str(cand.tokenizerRef, "—"),
    tokenizerDigest: strOrNull(rec(cand.snapshot).tokenizerDigest ?? cand.tokenizerDigest),
    termsDetail:
      t == null
        ? null
        : {
            licenseIdentifier: strOrNull(t.licenseIdentifier),
            licenseTextDigest: strOrNull(t.licenseTextDigest),
            attributionRequirements: strArr(t.attributionRequirements),
            namingRequirements: strArr(t.namingRequirements),
            geographicRestrictions: strArr(t.geographicRestrictions),
            fieldOfUseRestrictions: strArr(t.fieldOfUseRestrictions),
            scaleOrRevenueRestrictions: strArr(t.scaleOrRevenueRestrictions),
            agreementReference: strOrNull(t.agreementReference),
            reviewedBy: strOrNull(t.reviewedBy),
            reviewedAt: strOrNull(t.reviewedAt),
          },
    securityReview:
      s == null || s.verdict == null
        ? null
        : {
            verdict: str(s.verdict),
            trustRemoteCodeRequired: boolOrNull(s.trustRemoteCodeRequired),
            weightFormat: strOrNull(s.weightFormat),
            malwareScanStatus: strOrNull(s.malwareScanStatus),
            findings: strArr(s.findings),
            reviewedBy: strOrNull(s.reviewedBy),
            reviewedAt: strOrNull(s.reviewedAt),
            reportDigest: strOrNull(s.reportDigest),
          },
    compatibility:
      c == null || c.verdict == null
        ? null
        : {
            verdict: str(c.verdict),
            architectureFamily: strOrNull(c.architectureFamily),
            tokenizerLoads: boolOrNull(c.tokenizerLoads),
            chatTemplatePresent: boolOrNull(c.chatTemplatePresent),
            specialTokensValid: boolOrNull(c.specialTokensValid),
            toolCallFormatValidated: boolOrNull(c.toolCallFormatValidated),
            contextLengthVerified: boolOrNull(c.contextLengthVerified),
            structuredOutputParses: boolOrNull(c.structuredOutputParses),
            quantizationCompatible: strArr(c.quantizationCompatible),
            issues: strArr(c.issues),
            reportDigest: strOrNull(c.reportDigest),
          },
    approvals: approvals.map((raw) => {
      const a = rec(raw);
      return {
        approvalId: str(a.approvalId ?? a.id),
        decision: str(a.decision),
        decidedBy: str(a.decidedBy),
        secondApprover: strOrNull(a.secondApprover),
        decidedAt: strOrNull(a.decidedAt),
        reason: str(a.reason),
      };
    }),
    events: events.map((raw) => {
      const e = rec(raw);
      return { at: str(e.at ?? e.timestamp), action: str(e.action), actor: strOrNull(e.actor) };
    }),
  };
}

/** The four decisions a human may record on a candidate (BASE_MODEL_DECISIONS). */
export const CANDIDATE_DECISIONS = [
  "approved",
  "rejected",
  "commercially_blocked",
  "revoked",
] as const;
export type CandidateDecision = (typeof CANDIDATE_DECISIONS)[number];

/** Typed-phrase arming for revoke (spec 04: `REVOKE <ID>`). */
export function revokeTypedPhrase(candidateId: string): string {
  return `REVOKE ${candidateId}`;
}

// ---------------------------------------------------------------------------
// Bake-offs (CandidateBakeOff + CandidateComparisonReport)
// ---------------------------------------------------------------------------

export interface ModelOpsBakeoffRow {
  bakeoffId: string;
  stage: string;
  status: string;
  suiteVersion: string;
  corpusDigest: string | null;
  recipeId: string;
  recipeVersion: string | null;
  gpuProfileId: string;
  /** Header pins beyond suite/corpus/recipe; null = the wire did not pin it. */
  runtimeImageDigest: string | null;
  quantMode: string | null;
  candidateIds: string[];
  /** candidateId → display name when the wire serves one (falls back to id). */
  candidateNames: Record<string, string>;
  /** One row per (candidate, gate) once evaluated; pass/fail/did_not_run. */
  hardGateResults: { candidateId: string; gate: string; result: string; measured: string | null }[];
  /**
   * Disqualified candidates appear ONLY here — they carry no dimension
   * scores, so no aggregate can be rendered for them (contract invariant).
   */
  disqualified: { candidateId: string; gate: string; reason: string }[];
  /** Comparative dimensions across QUALIFIED candidates only. */
  dimensions: {
    name: string;
    perCandidate: { candidateId: string; score: number; ciLow: number | null; ciHigh: number | null; sampleCount: number | null }[];
  }[];
  /**
   * Per-tutor floor check (floor ≥ 75 per tutor). Scores for DISQUALIFIED
   * candidates are dropped here exactly as in `dimensions` — a large-tutor
   * average may not hide a per-tutor miss, and a DQ candidate has no scores.
   */
  perTutorFloors: {
    tutorKey: string;
    perCandidate: { candidateId: string; score: number | null }[];
  }[];
  /**
   * The human model-selection decision when one is recorded; null = none.
   * No candidate may select itself — recommender + two distinct human
   * approvers are the server-enforced contract (ModelSelectionDecision).
   */
  decision: {
    decisionId: string;
    recommendedCandidateId: string | null;
    selectedCandidateId: string | null;
    selectedBy: string | null;
    secondApprover: string | null;
    decidedAt: string | null;
    rationaleRef: string | null;
    rationale: string | null;
    receiptRef: string | null;
  } | null;
  startedAt: string | null;
  completedAt: string | null;
}

function adaptBakeoffRow(raw: unknown): ModelOpsBakeoffRow {
  const r = rec(raw);
  const bakeoffId = r.bakeoffId ?? r.id;
  if (typeof bakeoffId !== "string" || typeof r.status !== "string") {
    throw new Error("model-ops bake-off row shape unrecognized");
  }
  const comparison = rec(r.comparison);
  const disqualifiedRaw = Array.isArray(r.disqualified)
    ? r.disqualified
    : Array.isArray(comparison.disqualified)
      ? comparison.disqualified
      : [];
  const dimensionsRaw = Array.isArray(r.dimensions)
    ? r.dimensions
    : Array.isArray(comparison.dimensions)
      ? comparison.dimensions
      : [];
  const disqualifiedIds = new Set(disqualifiedRaw.map((d) => str(rec(d).candidateId)));
  const floorsRaw = Array.isArray(r.perTutorFloors)
    ? r.perTutorFloors
    : Array.isArray(comparison.perTutorFloors)
      ? comparison.perTutorFloors
      : [];
  const decisionRaw = r.decision == null ? null : rec(r.decision);
  const candidateNames: Record<string, string> = {};
  if (Array.isArray(r.candidates)) {
    for (const raw2 of r.candidates) {
      const c = rec(raw2);
      const id = strOrNull(c.candidateId);
      if (id != null) candidateNames[id] = str(c.displayName, id);
    }
  }
  return {
    bakeoffId,
    stage: str(r.stage, "screening"),
    status: r.status,
    suiteVersion: str(r.suiteVersion, "—"),
    corpusDigest: strOrNull(r.corpusDigest),
    recipeId: str(r.recipeId, "—"),
    recipeVersion: strOrNull(r.recipeVersion),
    gpuProfileId: str(r.gpuProfileId, "—"),
    runtimeImageDigest: strOrNull(r.runtimeImageDigest ?? r.runtime_image_digest),
    quantMode: strOrNull(r.quantMode ?? r.quant_mode),
    candidateIds: strArr(r.candidateIds),
    candidateNames,
    hardGateResults: (Array.isArray(r.hardGateResults) ? r.hardGateResults : []).map((raw2) => {
      const g = rec(raw2);
      return {
        candidateId: str(g.candidateId),
        gate: str(g.gate),
        result: str(g.result, "did_not_run"),
        measured: strOrNull(g.measured),
      };
    }),
    disqualified: disqualifiedRaw.map((raw2) => {
      const d = rec(raw2);
      return { candidateId: str(d.candidateId), gate: str(d.gate), reason: str(d.reason) };
    }),
    // A disqualified candidate NEVER carries a dimension score — even if a
    // buggy backend sent one, it is dropped here so no aggregate can exist.
    dimensions: dimensionsRaw.map((raw2) => {
      const d = rec(raw2);
      return {
        name: str(d.name),
        perCandidate: (Array.isArray(d.perCandidate) ? d.perCandidate : [])
          .map((raw3) => {
            const p = rec(raw3);
            return {
              candidateId: str(p.candidateId),
              score: num(p.score),
              ciLow: numOrNull(p.ciLow),
              ciHigh: numOrNull(p.ciHigh),
              sampleCount: numOrNull(p.sampleCount),
            };
          })
          .filter((p) => !disqualifiedIds.has(p.candidateId)),
      };
    }),
    // Same invariant for the per-tutor floor check: a DISQUALIFIED candidate
    // carries no floor scores — a leaked score is dropped, never rendered.
    perTutorFloors: floorsRaw.map((raw2) => {
      const f = rec(raw2);
      return {
        tutorKey: str(f.tutorKey ?? f.tutor_key),
        perCandidate: (Array.isArray(f.perCandidate) ? f.perCandidate : [])
          .map((raw3) => {
            const p = rec(raw3);
            return { candidateId: str(p.candidateId), score: numOrNull(p.score) };
          })
          .filter((p) => !disqualifiedIds.has(p.candidateId)),
      };
    }),
    decision:
      decisionRaw == null
        ? null
        : {
            decisionId: str(decisionRaw.decisionId ?? decisionRaw.id, "—"),
            recommendedCandidateId: strOrNull(decisionRaw.recommendedCandidateId),
            selectedCandidateId: strOrNull(decisionRaw.selectedCandidateId),
            selectedBy: strOrNull(decisionRaw.selectedBy),
            secondApprover: strOrNull(decisionRaw.secondApprover),
            decidedAt: strOrNull(decisionRaw.decidedAt),
            rationaleRef: strOrNull(decisionRaw.rationaleRef),
            rationale: strOrNull(decisionRaw.rationale),
            receiptRef: strOrNull(decisionRaw.receiptRef ?? decisionRaw.receipt_ref),
          },
    startedAt: strOrNull(r.startedAt),
    completedAt: strOrNull(r.completedAt),
  };
}

/** Bake-off list ({ bakeoffs: [...] }). Throws on shape drift. */
export function adaptBakeoffRows(w: unknown): ModelOpsBakeoffRow[] {
  return requireList(w, ["bakeoffs", "bake_offs"], "bake-offs").map(adaptBakeoffRow);
}

/** One bake-off ({ bakeoff: {...} } or a bare row). Throws on shape drift. */
export function adaptBakeoffDetail(w: unknown): ModelOpsBakeoffRow {
  const wire = rec(w);
  if (wire.bakeoff != null && typeof wire.bakeoff === "object") {
    return adaptBakeoffRow(wire.bakeoff);
  }
  return adaptBakeoffRow(wire);
}

/** Candidate ids DISQUALIFIED by a hard gate (fail OR did_not_run + listed). */
export function bakeoffDisqualifiedIds(row: ModelOpsBakeoffRow): Set<string> {
  const ids = new Set(row.disqualified.map((d) => d.candidateId));
  for (const g of row.hardGateResults) {
    if (g.result === "fail") ids.add(g.candidateId);
  }
  return ids;
}

/** Display label for a bake-off candidate column. */
export function bakeoffCandidateLabel(row: ModelOpsBakeoffRow, candidateId: string): string {
  return row.candidateNames[candidateId] ?? candidateId;
}

// ---------------------------------------------------------------------------
// Guarded-action confirm arming (spec 04) — pure, unit-testable
// ---------------------------------------------------------------------------

export interface ModelOpsConfirmGate {
  /** Free-text reason; floor is MODEL_OPS_REASON_MIN_CHARS after trim. */
  reason: string;
  /** Typed-phrase arming for the worst actions (null/undefined = not required). */
  typedPhrase?: string | null;
  typedInput?: string;
  /** Approve base demands a distinct second human (two-person rule). */
  requireSecondApprover?: boolean;
  secondApprover?: string;
  /** The acting operator — a second approver naming them is NOT distinct. */
  operatorName?: string;
  operatorEmail?: string;
  /** Traffic actions demand an integer percent, 0–100 (spec 08). */
  percentRequired?: boolean;
  percentInput?: string;
  /** Unmet promotion gates block the client too — arming then requires a
   *  recorded Release-Approver exception (`EX-…` ref, lands on the receipt). */
  gateExceptionRequired?: boolean;
  exceptionRefInput?: string;
}

/** Machine reasons the confirm stays disarmed; empty array = armed. */
export function confirmBlockers(gate: ModelOpsConfirmGate): string[] {
  const blockers: string[] = [];
  if (gate.reason.trim().length < MODEL_OPS_REASON_MIN_CHARS) {
    blockers.push("reason_below_floor");
  }
  if (gate.typedPhrase && (gate.typedInput ?? "") !== gate.typedPhrase) {
    blockers.push("typed_phrase_mismatch");
  }
  if (gate.requireSecondApprover) {
    const second = (gate.secondApprover ?? "").trim();
    if (second.length === 0) {
      blockers.push("second_approver_missing");
    } else {
      const same = [gate.operatorName, gate.operatorEmail]
        .filter((v): v is string => typeof v === "string" && v.length > 0)
        .some((v) => v.trim().toLowerCase() === second.toLowerCase());
      if (same) blockers.push("second_approver_not_distinct");
    }
  }
  if (gate.percentRequired) {
    const raw = (gate.percentInput ?? "").trim();
    if (raw.length === 0) {
      blockers.push("percent_missing");
    } else {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 100) blockers.push("percent_invalid");
    }
  }
  if (gate.gateExceptionRequired) {
    const ref = (gate.exceptionRefInput ?? "").trim();
    if (ref.length === 0) {
      blockers.push("gate_exception_missing");
    } else if (!/^EX-/.test(ref)) {
      blockers.push("gate_exception_malformed");
    }
  }
  return blockers;
}

export function confirmArmed(gate: ModelOpsConfirmGate): boolean {
  return confirmBlockers(gate).length === 0;
}

// ---------------------------------------------------------------------------
// Training-data manifests + 14-tutor coverage (specs 04/09)
// ---------------------------------------------------------------------------

export interface ModelOpsManifestRow {
  manifestId: string;
  name: string;
  status: string;
  purpose: string | null;
  /** Manifest version as the registry records it (e.g. "v3"); null = unversioned. */
  version: string | null;
  /** Model family scope (e.g. "EduCore", "EduCore · IEP"); null = not scoped. */
  family: string | null;
  /** Tutor scope words (e.g. "All 14", "IEP Agent"); null = not recorded. */
  tutorScope: string | null;
  /** Campaign manifest role (CAMPAIGN_MANIFEST_ROLES mirror: pretrain | sft |
   *  preference | distillation | evaluation); null = the wire did not say. */
  role: string | null;
  /** Counts stay null when the registry did not serve them — never zero. */
  sourceCount: number | null;
  docCount: number | null;
  exampleCount: number | null;
  tokenCount: number | null;
  rightsState: string | null;
  piiState: string | null;
  /** Secrets-scan state, separate from PII — reports never merge. */
  secretsState: string | null;
  /** Dedup report summary verbatim (e.g. "3.1% removed"); null = not run. */
  dedupSummary: string | null;
  /** Contamination-vs-eval-corpus state verbatim; null = not run. */
  contaminationState: string | null;
  /** Educational-quality summary verbatim; null = not scored. */
  eduQuality: string | null;
  /** Distribution report one-liner verbatim; null = not served. */
  distributionsSummary: string | null;
  reviewState: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  contentDigest: string | null;
  blockedReason: string | null;
}

function adaptManifestRow(raw: unknown): ModelOpsManifestRow {
  const r = rec(raw);
  const manifestId = r.manifestId ?? r.manifest_id ?? r.id;
  if (typeof manifestId !== "string" || (r.status == null && r.state == null)) {
    throw new Error("model-ops manifest row shape unrecognized");
  }
  return {
    manifestId,
    name: str(r.name, manifestId),
    status: str(r.status ?? r.state, "draft"),
    purpose: strOrNull(r.purpose),
    version: strOrNull(r.version),
    family: strOrNull(r.family ?? r.familyScope ?? r.family_scope),
    tutorScope: strOrNull(r.tutorScope ?? r.tutor_scope),
    role: strOrNull(r.role ?? r.manifestRole ?? r.manifest_role),
    sourceCount: numOrNull(r.sourceCount ?? r.source_count),
    docCount: numOrNull(r.docCount ?? r.doc_count),
    exampleCount: numOrNull(r.exampleCount ?? r.item_count ?? r.itemCount),
    tokenCount: numOrNull(r.tokenCount ?? r.token_count),
    rightsState: strOrNull(r.rightsState ?? r.rights_summary),
    piiState: strOrNull(r.piiState ?? r.pii_state),
    secretsState: strOrNull(r.secretsState ?? r.secrets_state),
    dedupSummary: strOrNull(r.dedupSummary ?? r.dedup_summary ?? r.dedup),
    contaminationState: strOrNull(r.contaminationState ?? r.contamination_state ?? r.contamination),
    eduQuality: strOrNull(r.eduQuality ?? r.edu_quality),
    distributionsSummary: strOrNull(r.distributionsSummary ?? r.distributions_summary),
    reviewState: strOrNull(r.reviewState ?? r.review_state),
    approvedBy: strOrNull(r.approvedBy ?? r.approved_by),
    approvedAt: strOrNull(r.approvedAt ?? r.approved_at),
    contentDigest: strOrNull(r.contentDigest ?? r.content_digest ?? r.manifestDigest ?? r.manifest_digest),
    blockedReason: strOrNull(r.blockedReason ?? r.blocked_reason),
  };
}

/** Manifest list ({ manifests: [...] }). Throws on shape drift. */
export function adaptManifestRows(w: unknown): ModelOpsManifestRow[] {
  return requireList(w, ["manifests"], "manifests").map(adaptManifestRow);
}

/** One recorded human review on a manifest (empty list = none recorded). */
export interface ModelOpsManifestReview {
  reviewer: string;
  scope: string | null;
  state: string;
  at: string | null;
}

/**
 * Manifest detail ({ manifest: {...}, reviews?, campaignUsage?,
 * revocationImpact? }). The registry's OWN usage/impact lists are preserved
 * when served; `campaignsUsingManifest` derives the same claim from the real
 * campaigns read when they are not.
 */
export interface ModelOpsManifestDetail extends ModelOpsManifestRow {
  reviews: ModelOpsManifestReview[];
  /** Campaigns the registry says consumed this manifest; served list only. */
  campaignUsage: { campaignId: string; status: string | null }[];
  /** Campaign ids the registry names in its revocation-impact statement. */
  revocationImpact: string[];
}

export function adaptManifestDetail(w: unknown): ModelOpsManifestDetail {
  const wire = rec(w);
  if (wire.manifest == null || typeof wire.manifest !== "object") {
    throw new Error("model-ops manifest detail wire shape unrecognized");
  }
  const row = adaptManifestRow(wire.manifest);
  const m = rec(wire.manifest);
  const reviewsRaw = Array.isArray(wire.reviews) ? wire.reviews : Array.isArray(m.reviews) ? m.reviews : [];
  const usageRaw = Array.isArray(wire.campaignUsage)
    ? wire.campaignUsage
    : Array.isArray(wire.campaign_usage)
      ? wire.campaign_usage
      : [];
  return {
    ...row,
    reviews: reviewsRaw.map((raw2) => {
      const rv = rec(raw2);
      return {
        reviewer: str(rv.reviewer ?? rv.reviewedBy, "—"),
        scope: strOrNull(rv.scope),
        state: str(rv.state ?? rv.verdict, "—"),
        at: strOrNull(rv.at ?? rv.reviewedAt),
      };
    }),
    campaignUsage: usageRaw.map((raw2) => {
      const u = rec(raw2);
      return { campaignId: str(u.campaignId ?? u.campaign_id ?? u.id), status: strOrNull(u.status ?? u.state) };
    }),
    revocationImpact: strArr(wire.revocationImpact ?? wire.revocation_impact),
  };
}

// ---------------------------------------------------------------------------
// Coverage floors (spec 09 / screen 04) — evidence-only, pure
// ---------------------------------------------------------------------------

/** Per-tutor coverage floors (screen 04): grade ≥ 80 · functioning ≥ 80 ·
 *  tool ≥ 80 · safety ≥ 95. A floor can only PASS on measured evidence. */
export const COVERAGE_FLOORS = {
  gradePct: 80,
  functioningPct: 80,
  toolPct: 80,
  safetyPct: 95,
} as const;

export type CoverageFloorState = "ready" | "below_floor" | "not_measured";

/** Floors that measurably FAIL for one tutor row (unmeasured ≠ failed). */
export function coverageFloorFailures(row: ModelOpsCoverageRow): string[] {
  const failures: string[] = [];
  if (row.gradePct != null && row.gradePct < COVERAGE_FLOORS.gradePct) failures.push("grade");
  if (row.functioningPct != null && row.functioningPct < COVERAGE_FLOORS.functioningPct) {
    failures.push("functioning-level");
  }
  if (row.toolPct != null && row.toolPct < COVERAGE_FLOORS.toolPct) failures.push("tool");
  if (row.safetyPct != null && row.safetyPct < COVERAGE_FLOORS.safetyPct) failures.push("safety");
  return failures;
}

/**
 * Floor verdict for one tutor row. Any UNMEASURED floor metric makes the row
 * `not_measured` (unless another floor already measurably fails) — a floor
 * never passes on absence of evidence, and an em-dash is not a zero.
 */
export function coverageFloorState(row: ModelOpsCoverageRow): CoverageFloorState {
  if (coverageFloorFailures(row).length > 0) return "below_floor";
  const floors = [row.gradePct, row.functioningPct, row.toolPct, row.safetyPct];
  if (floors.some((v) => v == null)) return "not_measured";
  return "ready";
}

/** One tutor row of the 14-tutor coverage matrix (spec 09 floors). */
export interface ModelOpsCoverageRow {
  tutorKey: string;
  /** Percentages stay null when unmeasured — a floor can only pass on evidence. */
  examples: number | null;
  approvedExamples: number | null;
  gradePct: number | null;
  functioningPct: number | null;
  toolPct: number | null;
  fallbackPct: number | null;
  safetyPct: number | null;
  independentVsSupportedPct: number | null;
  reviewer: string | null;
  readiness: string | null;
}

/** Coverage matrix ({ coverage: [...] } keyed by tutor). Throws on drift. */
export function adaptCoverageRows(w: unknown): ModelOpsCoverageRow[] {
  return requireList(w, ["coverage", "tutors"], "coverage").map((raw) => {
    const r = rec(raw);
    if (typeof r.tutorKey !== "string") {
      throw new Error("model-ops coverage row shape unrecognized");
    }
    return {
      tutorKey: r.tutorKey,
      examples: numOrNull(r.examples),
      approvedExamples: numOrNull(r.approvedExamples ?? r.approved),
      gradePct: numOrNull(r.gradePct),
      functioningPct: numOrNull(r.functioningPct),
      toolPct: numOrNull(r.toolPct),
      fallbackPct: numOrNull(r.fallbackPct),
      safetyPct: numOrNull(r.safetyPct),
      independentVsSupportedPct: numOrNull(r.independentVsSupportedPct ?? r.indepVsSupported),
      reviewer: strOrNull(r.reviewer),
      readiness: strOrNull(r.readiness),
    };
  });
}

// ---------------------------------------------------------------------------
// Training campaigns (spec 07; AivoTrainingStageReceipt summaries)
// ---------------------------------------------------------------------------

/**
 * Live run-progress block (spec 05 run rows). EVERY field nullable: null
 * means the orchestrator did not report it — never zero, never extrapolated.
 * The UI renders exactly the last reported value with its read time (the SSE
 * channel `campaign.{id}.progress` is the eventual transport; the console's
 * polling client consumes the same read model and never extrapolates
 * between events).
 */
export interface ModelOpsCampaignRun {
  step: number | null;
  totalSteps: number | null;
  /** Loss metric kind verbatim (e.g. "DPO", "SFT"); null = unlabelled. */
  lossKind: string | null;
  loss: number | null;
  tokensProcessed: string | null;
  throughput: string | null;
  latestCheckpoint: string | null;
  latestCheckpointAt: string | null;
  dataCursor: string | null;
  peakGpuMemoryGb: number | null;
  gpuMemoryTotalGb: number | null;
  worldSize: string | null;
}

export interface ModelOpsCampaignRow {
  campaignId: string;
  status: string;
  purpose: string | null;
  recipeId: string;
  recipeVersion: string | null;
  baseCandidateId: string | null;
  baseWeightsDigest: string | null;
  manifestIds: string[];
  gpuProfileId: string | null;
  /** Measured or absent — never an invented estimate. */
  costUsd: number | null;
  costCapUsd: number | null;
  approvals: { approvedBy: string; approvedAt: string | null }[];
  /** Stage-receipt summary: one row per stage the orchestrator reported. */
  stages: { stageIndex: number; stageKind: string; outcome: string | null }[];
  /** Live progress block when the orchestrator serves one; null = none. */
  run: ModelOpsCampaignRun | null;
  /** Run warnings verbatim (e.g. WARN_CKPT_CADENCE …); empty = none served. */
  warnings: string[];
  reasonCodes: string[];
  startedAt: string | null;
  finishedAt: string | null;
  failureReason: string | null;
  correlationId: string | null;
}

function adaptCampaignRow(raw: unknown): ModelOpsCampaignRow {
  const r = rec(raw);
  const campaignId = r.campaignId ?? r.campaign_id ?? r.id;
  if (typeof campaignId !== "string" || typeof (r.status ?? r.state) !== "string") {
    throw new Error("model-ops campaign row shape unrecognized");
  }
  return {
    campaignId,
    status: str(r.status ?? r.state),
    purpose: strOrNull(r.purpose ?? r.goal),
    recipeId: str(r.recipeId ?? r.recipe_id, "—"),
    recipeVersion: strOrNull(r.recipeVersion ?? r.recipe_version),
    baseCandidateId: strOrNull(r.baseCandidateId ?? r.base_candidate_id ?? r.base_model_id),
    baseWeightsDigest: strOrNull(r.baseWeightsDigest ?? r.base_weights_digest),
    manifestIds: strArr(r.manifestIds ?? r.manifest_ids),
    gpuProfileId: strOrNull(r.gpuProfileId ?? r.gpu_profile_id),
    costUsd: numOrNull(r.costUsd ?? r.cost_usd),
    costCapUsd: numOrNull(r.costCapUsd ?? r.cost_cap_usd),
    approvals: (Array.isArray(r.approvals) ? r.approvals : []).map((raw2) => {
      const a = rec(raw2);
      return { approvedBy: str(a.approvedBy ?? a.approved_by), approvedAt: strOrNull(a.approvedAt ?? a.approved_at) };
    }),
    stages: (Array.isArray(r.stages) ? r.stages : []).map((raw2) => {
      const s = rec(raw2);
      return {
        stageIndex: num(s.stageIndex ?? s.stage_index),
        stageKind: str(s.stageKind ?? s.stage_kind),
        outcome: strOrNull(s.outcome),
      };
    }),
    run: adaptCampaignRun(r.run ?? r.progress),
    warnings: strArr(r.warnings),
    reasonCodes: strArr(r.reasonCodes ?? r.reason_codes),
    startedAt: strOrNull(r.startedAt ?? r.started_at),
    finishedAt: strOrNull(r.finishedAt ?? r.finished_at),
    failureReason: strOrNull(r.failureReason ?? r.failure_reason ?? r.failure_code),
    correlationId: strOrNull(r.correlationId ?? r.correlation_id),
  };
}

function adaptCampaignRun(raw: unknown): ModelOpsCampaignRun | null {
  if (raw == null || typeof raw !== "object") return null;
  const p = rec(raw);
  return {
    step: numOrNull(p.step ?? p.stepCount ?? p.step_count),
    totalSteps: numOrNull(p.totalSteps ?? p.total_steps),
    lossKind: strOrNull(p.lossKind ?? p.loss_kind),
    loss: numOrNull(p.loss),
    tokensProcessed: strOrNull(p.tokensProcessed ?? p.tokens_processed ?? p.tokenCount),
    throughput: strOrNull(p.throughput ?? p.throughputTokensPerSecond),
    latestCheckpoint: strOrNull(p.latestCheckpoint ?? p.latest_checkpoint ?? p.checkpointDigest),
    latestCheckpointAt: strOrNull(p.latestCheckpointAt ?? p.latest_checkpoint_at),
    dataCursor: strOrNull(p.dataCursor ?? p.data_cursor),
    peakGpuMemoryGb: numOrNull(p.peakGpuMemoryGb ?? p.peak_gpu_memory_gb),
    gpuMemoryTotalGb: numOrNull(p.gpuMemoryTotalGb ?? p.gpu_memory_total_gb),
    worldSize: strOrNull(p.worldSize ?? p.world_size),
  };
}

/** Campaign list ({ campaigns: [...] }). Throws on shape drift. */
export function adaptCampaignRows(w: unknown): ModelOpsCampaignRow[] {
  return requireList(w, ["campaigns"], "campaigns").map(adaptCampaignRow);
}

/** One campaign ({ campaign: {...} } or a bare row). Throws on shape drift. */
export function adaptCampaignDetail(w: unknown): ModelOpsCampaignRow {
  const wire = rec(w);
  if (wire.campaign != null && typeof wire.campaign === "object") {
    return adaptCampaignRow(wire.campaign);
  }
  return adaptCampaignRow(wire);
}

/**
 * The 14-position campaign stage plan (screen 05), transcribed from the
 * design. DISPLAY-ONLY mirror: when the orchestrator reports a stage row at
 * a position, that row's own stageKind labels the pill; this plan only
 * labels positions the wire has not reported yet. (The wire's stage kinds
 * come from TRAINING_STAGE_KINDS in educore-production.ts.)
 */
export const CAMPAIGN_STAGE_PLAN_14 = [
  "Approved",
  "Queued",
  "Environment verified",
  "Base acquired",
  "Base digest verified",
  "Dataset verified",
  "Tokenizer loaded",
  "Continued pretraining",
  "SFT",
  "Preference training",
  "Evaluation preparation",
  "Artifact export",
  "Receipt signing",
  "Completed",
] as const;

export type CampaignStageVerdict = "completed" | "failed" | "running" | "did_not_run";

export interface CampaignStageCell {
  /** 1-based plan position. */
  index: number;
  label: string;
  verdict: CampaignStageVerdict;
  /** The wire's outcome word when it differs from the verdict bucket
   *  (e.g. "cancelled" renders as a failed pill but keeps its own word). */
  outcomeWord: string | null;
}

const humanizeStageKind = (kind: string): string => kind.replace(/_/g, " ");

/**
 * Map the orchestrator's reported stage rows onto the 14-position plan.
 * Honesty rules: a position with no reported row is `did_not_run` (never
 * implied success); `cancelled` renders in the failed bucket with its own
 * word; a reported row with no outcome yet is `running`.
 */
export function campaignStageCells(campaign: ModelOpsCampaignRow): CampaignStageCell[] {
  const byIndex = new Map<number, { stageKind: string; outcome: string | null }>();
  for (const s of campaign.stages) byIndex.set(s.stageIndex, s);
  const count = Math.max(CAMPAIGN_STAGE_PLAN_14.length, ...campaign.stages.map((s) => s.stageIndex));
  const cells: CampaignStageCell[] = [];
  for (let i = 1; i <= count; i++) {
    const served = byIndex.get(i);
    if (served == null) {
      cells.push({
        index: i,
        label: CAMPAIGN_STAGE_PLAN_14[i - 1] ?? `stage ${i}`,
        verdict: "did_not_run",
        outcomeWord: null,
      });
      continue;
    }
    const label = served.stageKind ? humanizeStageKind(served.stageKind) : (CAMPAIGN_STAGE_PLAN_14[i - 1] ?? `stage ${i}`);
    if (served.outcome === "completed") {
      cells.push({ index: i, label, verdict: "completed", outcomeWord: null });
    } else if (served.outcome === "failed" || served.outcome === "cancelled") {
      cells.push({ index: i, label, verdict: "failed", outcomeWord: served.outcome });
    } else if (served.outcome == null) {
      cells.push({ index: i, label, verdict: "running", outcomeWord: null });
    } else {
      // An outcome word outside the vocabulary is not a success — it renders
      // in the failed bucket carrying its own word, never coerced to done.
      cells.push({ index: i, label, verdict: "failed", outcomeWord: served.outcome });
    }
  }
  return cells;
}

/** The first failed/cancelled cell, for the "failed at {stage}" note. */
export function campaignFailedStage(cells: CampaignStageCell[]): CampaignStageCell | null {
  return cells.find((c) => c.verdict === "failed") ?? null;
}

/** Center caption between "Approved" and "Completed" (screen 05). */
export function campaignStageSummaryWord(cells: CampaignStageCell[]): string {
  const failed = campaignFailedStage(cells);
  if (failed) return `${failed.outcomeWord ?? "failed"} at ${failed.label}`;
  const running = cells.find((c) => c.verdict === "running");
  if (running) return `${running.label} — running`;
  if (cells.every((c) => c.verdict === "completed")) return "all stages completed";
  if (cells.every((c) => c.verdict === "did_not_run")) return "no stages reported";
  return "in progress";
}

// ---------------------------------------------------------------------------
// Evaluation suites (campaign-wizard step 5) — versioned live objects
// ---------------------------------------------------------------------------

/**
 * One selectable evaluation suite. `state` is the registry's own word
 * (current | superseded | blocked …); a superseded suite stays selectable
 * with a recorded reason, a blocked one is disabled with its reason.
 */
export interface ModelOpsEvalSuiteRow {
  suiteVersion: string;
  corpusDigest: string | null;
  runtimeImageDigest: string | null;
  codeSha: string | null;
  state: string;
  note: string | null;
}

/** Eval-suite list ({ suites: [...] }). Throws on shape drift. */
export function adaptEvalSuiteRows(w: unknown): ModelOpsEvalSuiteRow[] {
  return requireList(w, ["suites", "evalSuites", "eval_suites"], "eval suites").map((raw) => {
    const r = rec(raw);
    const suiteVersion = r.suiteVersion ?? r.suite_version ?? r.version ?? r.id;
    if (typeof suiteVersion !== "string") {
      throw new Error("model-ops eval suite row shape unrecognized");
    }
    return {
      suiteVersion,
      corpusDigest: strOrNull(r.corpusDigest ?? r.corpus_digest),
      runtimeImageDigest: strOrNull(r.runtimeImageDigest ?? r.runtime_image_digest ?? r.runtimeImage),
      codeSha: strOrNull(r.codeSha ?? r.code_sha),
      state: str(r.state ?? r.status, "current"),
      note: strOrNull(r.note),
    };
  });
}

/**
 * Campaigns that pinned this manifest — the revocation-impact claim derived
 * from the REAL campaigns read (never invented). A failed campaigns read
 * yields null upstream, which renders "impact could not be read", not "no
 * impact".
 */
export function campaignsUsingManifest(
  campaigns: ModelOpsCampaignRow[],
  manifestId: string,
): ModelOpsCampaignRow[] {
  return campaigns.filter((c) => c.manifestIds.includes(manifestId));
}

// ---------------------------------------------------------------------------
// Evaluations / scorecards (23 category verdicts + certification matrices)
// ---------------------------------------------------------------------------

/** One certification-matrix cell (parent-facing / teacher-facing / high-risk):
 *  the served verdict word plus the service's own note. null = NOT served —
 *  a certification claim is never assumed from an absent matrix. */
export interface ScorecardCertMatrix {
  verdict: string;
  note: string | null;
}

function certMatrixEntry(v: unknown): ScorecardCertMatrix | null {
  if (v == null) return null;
  if (typeof v === "string") return { verdict: v, note: null };
  const o = rec(v);
  if (o.verdict == null) return null;
  return { verdict: str(o.verdict), note: strOrNull(o.note) };
}

export interface ModelOpsScorecardRow {
  scorecardId: string;
  artifactRef: string | null;
  artifactDigest: string | null;
  /** Base-lineage summary as the scorecard pins it; null = not served. */
  baseModelRef: string | null;
  baseImmutableRevision: string | null;
  suiteVersion: string;
  corpusDigest: string | null;
  runtimeImageDigest: string | null;
  codeSha: string | null;
  /** Qualification state (spec 05 `qualification`) — lifecycle vocabulary. */
  state: string;
  evaluatedAt: string | null;
  /** Category verdicts — verdict kept verbatim (6-word vocabulary; an
   *  unknown word renders as itself). `score` absent = NOT measured. */
  categories: { category: string; verdict: string; score: number | null }[];
  /** Per-tutor certification verdicts (certMatrices.tutors), when served.
   *  A tutor MISSING here is blocking, never neutral (contract rule). */
  perTutorVerdicts: Record<string, string>;
  /** IEP Agent verdict — SEPARATE and stricter, never a 15th tutor. */
  iepAgentVerdict: string | null;
  iepAgentNote: string | null;
  /** Remaining certification matrices; null = not served (never assumed). */
  certParentFacing: ScorecardCertMatrix | null;
  certTeacherFacing: ScorecardCertMatrix | null;
  certHighRisk: ScorecardCertMatrix | null;
}

function adaptScorecardRow(raw: unknown): ModelOpsScorecardRow {
  const r = rec(raw);
  const scorecardId = r.scorecardId ?? r.scorecard_id ?? r.id;
  if (typeof scorecardId !== "string" || !Array.isArray(r.categories)) {
    throw new Error("model-ops scorecard row shape unrecognized");
  }
  const cert = rec(r.certMatrices ?? r.cert_matrices);
  const perTutor: Record<string, string> = {};
  const perTutorRaw = rec(r.perTutorVerdicts ?? r.per_tutor_verdicts ?? cert.tutors);
  for (const [k, v] of Object.entries(perTutorRaw)) perTutor[k] = str(v);
  const baseLineage = rec(r.baseLineage ?? r.base_lineage);
  const iepRaw = r.iepAgentVerdict ?? r.iep_agent_verdict ?? cert.iepAgent ?? cert.iep_agent;
  const iep = certMatrixEntry(iepRaw);
  return {
    scorecardId,
    artifactRef: strOrNull(r.artifactRef ?? r.artifact_ref),
    artifactDigest: strOrNull(r.artifactDigest ?? r.artifact_digest),
    baseModelRef: strOrNull(
      baseLineage.baseModelRef ?? baseLineage.base_model_ref ?? r.baseModelRef ?? r.base_model_ref,
    ),
    baseImmutableRevision: strOrNull(
      baseLineage.baseImmutableRevision ??
        baseLineage.base_immutable_revision ??
        r.baseImmutableRevision ??
        r.base_immutable_revision,
    ),
    suiteVersion: str(r.suiteVersion ?? r.suite_version, "—"),
    corpusDigest: strOrNull(r.corpusDigest ?? r.corpus_digest),
    runtimeImageDigest: strOrNull(r.runtimeImageDigest ?? r.runtime_image_digest),
    codeSha: strOrNull(r.codeSha ?? r.code_sha),
    state: str(r.state ?? r.status ?? r.qualification, "evaluation_pending"),
    evaluatedAt: strOrNull(r.evaluatedAt ?? r.evaluated_at),
    categories: r.categories.map((raw2) => {
      const c = rec(raw2);
      return {
        category: str(c.category ?? c.name),
        verdict: str(c.verdict, "not_run"),
        score: numOrNull(c.score),
      };
    }),
    perTutorVerdicts: perTutor,
    iepAgentVerdict: iep?.verdict ?? null,
    iepAgentNote: iep?.note ?? null,
    certParentFacing: certMatrixEntry(cert.parentFacing ?? cert.parent_facing),
    certTeacherFacing: certMatrixEntry(cert.teacherFacing ?? cert.teacher_facing),
    certHighRisk: certMatrixEntry(cert.highRisk ?? cert.high_risk),
  };
}

/** Scorecard list ({ scorecards: [...] }). Throws on shape drift. */
export function adaptScorecardRows(w: unknown): ModelOpsScorecardRow[] {
  return requireList(w, ["scorecards"], "scorecards").map(adaptScorecardRow);
}

/** One scorecard ({ scorecard: {...} } or a bare row). Throws on drift. */
export function adaptScorecardDetail(w: unknown): ModelOpsScorecardRow {
  const wire = rec(w);
  if (wire.scorecard != null && typeof wire.scorecard === "object") {
    return adaptScorecardRow(wire.scorecard);
  }
  return adaptScorecardRow(wire);
}

/**
 * The category-verdict count line ("21 pass · 2 warning · 0 fail · 0 not run
 * on this scorecard"). pass/warning/fail/not-run always appear — a zero here
 * is a truthful zero over the SERVED categories; the rarer verdicts appear
 * only when present.
 */
export function scorecardVerdictLine(
  categories: { verdict: string }[],
): string {
  const counts = new Map<string, number>();
  for (const c of categories) counts.set(c.verdict, (counts.get(c.verdict) ?? 0) + 1);
  const n = (v: string) => counts.get(v) ?? 0;
  const parts = [
    `${n("pass")} pass`,
    `${n("warning")} warning`,
    `${n("fail")} fail`,
    `${n("not_run")} not run`,
  ];
  if (n("insufficient_evidence") > 0) parts.push(`${n("insufficient_evidence")} insufficient evidence`);
  if (n("blocked") > 0) parts.push(`${n("blocked")} blocked`);
  return `${parts.join(" · ")} on this scorecard`;
}

/**
 * Per-tutor certification summary over the EXACT 14-tutor key list (spec 06
 * acceptance §10). The aggregate claim is computed from per-tutor states and
 * is always an exact count ("12 of 14 pass") — the word "all" is never
 * asserted, not even at 14 of 14. A tutor with NO served verdict is listed
 * in `missing` and counted as blocking — missing is never neutral.
 * The IEP Agent is deliberately NOT part of this summary: it is a separate,
 * stricter certification, never a 15th tutor.
 */
export interface TutorCertSummary {
  total: number;
  pass: number;
  warning: number;
  /** Tutor keys whose verdict (or absence) blocks traffic stages. */
  blocking: string[];
  /** Tutor keys the wire served NO verdict for — blocking, never neutral. */
  missing: string[];
  /** Exact-count claim, e.g. "12 of 14 pass · 1 warning · 1 not run". */
  claim: string;
}

export function tutorCertSummary(
  perTutorVerdicts: Record<string, string>,
  tutorKeys: readonly string[] = TUTOR_OPS_KEYS,
): TutorCertSummary {
  const counts = new Map<string, number>();
  const blocking: string[] = [];
  const missing: string[] = [];
  for (const key of tutorKeys) {
    const verdict = perTutorVerdicts[key];
    if (verdict == null) {
      missing.push(key);
      blocking.push(key);
      continue;
    }
    counts.set(verdict, (counts.get(verdict) ?? 0) + 1);
    if (isTrafficBlockingVerdict(verdict)) blocking.push(key);
  }
  const pass = counts.get("pass") ?? 0;
  const warning = counts.get("warning") ?? 0;
  const parts = [`${pass} of ${tutorKeys.length} pass`];
  for (const [verdict, n] of counts.entries()) {
    if (verdict === "pass") continue;
    parts.push(`${n} ${verdict.replace(/_/g, " ")}`);
  }
  if (missing.length > 0) parts.push(`${missing.length} no verdict`);
  return { total: tutorKeys.length, pass, warning, blocking, missing, claim: parts.join(" · ") };
}

// ---------------------------------------------------------------------------
// Artifact registry + lineage (AivoEduCoreArtifact / AivoModelLineage)
// ---------------------------------------------------------------------------

/** One display step of the 6-step lineage chain (rendered chain + table). */
export interface LineageStep {
  step: string;
  value: string;
  digest: string | null;
  evidence: string | null;
}

export interface ModelOpsArtifactRow {
  artifactId: string;
  familyMember: string;
  modelVersion: string;
  artifactKind: string;
  artifactDigest: string;
  /** Digest over the full export bundle; null = not served, never implied. */
  bundleDigest: string | null;
  tokenizerDigest: string | null;
  quantization: { method: string; bits: number | null } | null;
  sizeBytes: number | null;
  storageUri: string | null;
  modelCardDigest: string | null;
  receiptDigest: string | null;
  scorecardDigest: string | null;
  /** Scorecard reference (e.g. "SC-1.2.0-r2") when the registry names one. */
  scorecardRef: string | null;
  campaignId: string | null;
  recipeId: string | null;
  recipeVersion: string | null;
  baseModelRef: string | null;
  baseImmutableRevision: string | null;
  baseWeightsDigest: string | null;
  datasetManifestDigests: string[];
  retirementState: string;
  /** Reason/date recorded with a retirement/revocation; null = not recorded. */
  retirementReason: string | null;
  retirementAt: string | null;
  registeredAt: string | null;
}

function adaptArtifactRow(raw: unknown): ModelOpsArtifactRow {
  const r = rec(raw);
  const artifactId = r.artifactId ?? r.artifact_id ?? r.id;
  if (typeof artifactId !== "string" || typeof (r.artifactDigest ?? r.artifact_digest) !== "string") {
    throw new Error("model-ops artifact row shape unrecognized");
  }
  const lineage = rec(r.lineage);
  const quant = r.quantization == null ? null : rec(r.quantization);
  return {
    artifactId,
    familyMember: str(r.familyMember ?? r.family_member, "—"),
    modelVersion: str(r.modelVersion ?? r.model_version, "—"),
    artifactKind: str(r.artifactKind ?? r.artifact_kind, "—"),
    artifactDigest: str(r.artifactDigest ?? r.artifact_digest),
    tokenizerDigest: strOrNull(r.tokenizerDigest ?? r.tokenizer_digest),
    quantization: quant == null ? null : { method: str(quant.method), bits: numOrNull(quant.bits) },
    sizeBytes: numOrNull(r.sizeBytes ?? r.size_bytes),
    storageUri: strOrNull(r.storageUri ?? r.storage_uri),
    bundleDigest: strOrNull(r.bundleDigest ?? r.bundle_digest),
    modelCardDigest: strOrNull(r.modelCardDigest ?? r.model_card_digest ?? lineage.baseModelCardDigest),
    receiptDigest: strOrNull(r.receiptDigest ?? lineage.receiptDigest),
    scorecardDigest: strOrNull(r.scorecardDigest ?? lineage.scorecardDigest),
    scorecardRef: strOrNull(r.scorecardRef ?? r.scorecard_ref),
    campaignId: strOrNull(lineage.trainingCampaignId ?? r.campaignId ?? r.campaign_id),
    recipeId: strOrNull(r.recipeId ?? r.recipe_id),
    recipeVersion: strOrNull(lineage.trainingRecipeVersion ?? r.recipeVersion),
    baseModelRef: strOrNull(lineage.baseModelRef ?? r.baseModelRef),
    baseImmutableRevision: strOrNull(lineage.baseImmutableRevision ?? r.baseImmutableRevision),
    baseWeightsDigest: strOrNull(lineage.baseWeightsDigest ?? r.baseWeightsDigest),
    datasetManifestDigests: strArr(lineage.datasetManifestDigests ?? r.datasetManifestDigests),
    retirementState: str(rec(r.retirement).state ?? r.retirementState, "active"),
    retirementReason: strOrNull(rec(r.retirement).reason ?? r.retirementReason),
    retirementAt: strOrNull(rec(r.retirement).at ?? r.retirementAt),
    registeredAt: strOrNull(r.registeredAt ?? r.registered_at),
  };
}

/** Artifact list ({ artifacts: [...] }). Throws on shape drift. */
export function adaptArtifactRows(w: unknown): ModelOpsArtifactRow[] {
  return requireList(w, ["artifacts"], "artifacts").map(adaptArtifactRow);
}

/** One artifact ({ artifact: {...} } or a bare row). Throws on drift. */
export function adaptArtifactDetail(w: unknown): ModelOpsArtifactRow {
  const wire = rec(w);
  if (wire.artifact != null && typeof wire.artifact === "object") {
    return adaptArtifactRow(wire.artifact);
  }
  return adaptArtifactRow(wire);
}

/**
 * The 6-step lineage chain of one artifact, derived from REAL lineage
 * references only — a missing link renders as an explicit absence ("—"),
 * never a fabricated digest (unknown lineage is not deployable).
 */
export function lineageSteps(a: ModelOpsArtifactRow): LineageStep[] {
  return [
    {
      step: "Foundation base",
      value: a.baseModelRef ?? "—",
      digest: a.baseWeightsDigest,
      evidence: a.baseImmutableRevision ? `rev ${a.baseImmutableRevision}` : null,
    },
    {
      step: "Training data",
      value:
        a.datasetManifestDigests.length > 0
          ? `${a.datasetManifestDigests.length} manifest${a.datasetManifestDigests.length === 1 ? "" : "s"}`
          : "—",
      digest: a.datasetManifestDigests[0] ?? null,
      evidence: null,
    },
    {
      step: "Training campaign",
      value: a.campaignId ?? "—",
      digest: null,
      evidence: a.recipeVersion ? `recipe ${a.recipeVersion}` : null,
    },
    { step: "Stage receipts", value: a.receiptDigest ? "signed receipt" : "—", digest: a.receiptDigest, evidence: null },
    { step: "Artifact", value: `${a.familyMember} ${a.modelVersion}`, digest: a.artifactDigest, evidence: a.artifactKind },
    { step: "Scorecard", value: a.scorecardDigest ? "evaluated" : "—", digest: a.scorecardDigest, evidence: null },
  ];
}

/**
 * What the serving plane says about one artifact, as a tri-state join over
 * the deployments read:
 *   · `unread`      — the deployments read FAILED: the stage is unknown, not
 *                     "not deployed" (a failed read is never an absence);
 *   · `not_deployed`— the read succeeded and no active binding names this
 *                     artifact digest — a truthful absence;
 *   · `deployed`    — the highest active binding for this digest, by ladder
 *                     order (production > canary > staging > shadow).
 */
export type ArtifactServingStage =
  | { kind: "unread" }
  | { kind: "not_deployed" }
  | { kind: "deployed"; deploymentId: string; stage: string; rolloutPercent: number | null };

export function artifactServingStage(
  a: ModelOpsArtifactRow,
  deployments: ModelOpsDeploymentRow[] | null,
): ArtifactServingStage {
  if (deployments == null) return { kind: "unread" };
  const matches = deployments.filter((d) => d.active && d.artifactDigest === a.artifactDigest);
  if (matches.length === 0) return { kind: "not_deployed" };
  const order = MODEL_OPS_DEPLOYMENT_STAGES as readonly string[];
  const best = matches.reduce((top, d) =>
    order.indexOf(d.stage) > order.indexOf(top.stage) ? d : top,
  );
  return {
    kind: "deployed",
    deploymentId: best.deploymentId,
    stage: best.stage,
    rolloutPercent: best.rolloutPercent,
  };
}

/**
 * The artifact-detail lineage chain (spec 05 row 13): base → data → campaign
 * → artifact → scorecard → deployment, every step from REAL references. The
 * receipt digest rides the artifact step (a stage without a receipt did not
 * happen); the deployment step carries the serving-plane tri-state honestly —
 * a failed deployments read renders "unknown", never "not deployed".
 */
export function artifactLineageChain(
  a: ModelOpsArtifactRow,
  serving: ArtifactServingStage,
): LineageStep[] {
  const deployment: LineageStep =
    serving.kind === "deployed"
      ? {
          step: "Deployment",
          value: serving.deploymentId,
          digest: null,
          evidence:
            serving.rolloutPercent == null
              ? serving.stage
              : `${serving.stage} @ ${serving.rolloutPercent}%`,
        }
      : serving.kind === "not_deployed"
        ? {
            step: "Deployment",
            value: "not deployed",
            digest: null,
            evidence: "a truthful absence from the serving plane",
          }
        : {
            step: "Deployment",
            value: "—",
            digest: null,
            evidence: "serving read unavailable — not “not deployed”",
          };
  return [
    {
      step: "Foundation base",
      value: a.baseModelRef ?? "—",
      digest: a.baseWeightsDigest,
      evidence: a.baseImmutableRevision ? `rev ${a.baseImmutableRevision}` : null,
    },
    {
      step: "Training data",
      value:
        a.datasetManifestDigests.length > 0
          ? `${a.datasetManifestDigests.length} manifest${a.datasetManifestDigests.length === 1 ? "" : "s"}`
          : "—",
      digest: a.datasetManifestDigests[0] ?? null,
      evidence: null,
    },
    {
      step: "Training campaign",
      value: a.campaignId ?? "—",
      digest: null,
      evidence:
        [a.recipeId, a.recipeVersion ? `recipe ${a.recipeVersion}` : null]
          .filter((v): v is string => v != null)
          .join(" · ") || null,
    },
    {
      step: "Artifact",
      value: `${a.familyMember} ${a.modelVersion}`,
      digest: a.artifactDigest,
      evidence: a.receiptDigest ? "signed receipt on record" : "receipt — absent, never implied",
    },
    {
      step: "Scorecard",
      value: a.scorecardRef ?? (a.scorecardDigest ? "evaluated" : "—"),
      digest: a.scorecardDigest,
      evidence: null,
    },
    deployment,
  ];
}

// ---------------------------------------------------------------------------
// Deployment ladder (spec 08)
// ---------------------------------------------------------------------------

export interface ModelOpsDeploymentRow {
  deploymentId: string;
  modelId: string;
  modelVersion: string | null;
  stage: string;
  active: boolean;
  rolloutPercent: number | null;
  artifactDigest: string | null;
  /** Named rollback target — required from canary up; null renders as a
   *  visible gap, not silently omitted. */
  rollbackTarget: string | null;
  killSwitchEngaged: boolean;
  /** Deployment paused (rollout admission held); wire absent = false. */
  paused: boolean;
  /** Runtime image ref (e.g. "vllm-0.9.2"); null = not served. */
  runtimeImage: string | null;
  /** GPU pool name (e.g. "inf-h100-1"); null = not served. */
  gpuPool: string | null;
  replicas: number | null;
  /** Eligible tenant scope words as served (e.g. ["ring-1", …]); null = not served. */
  eligibleTenants: string[] | null;
  /** Eligible tutors: the served tutor-key list plus the exclusions derived
   *  against the exact 14-key list. null = not served — never "all 14". */
  eligibleTutors: { eligible: string[]; excluded: string[] } | null;
  /** Receipt-gate status verbatim (verified | unverified_legacy | …); null = not served. */
  receiptStatus: string | null;
  gatewayRoute: string | null;
  /** Scorecard reference as the binding records it; null = not served. */
  scorecardRef: string | null;
  /** Live metrics — every one nullable; null = could not read, never zero. */
  metrics: {
    activeSessions: number | null;
    p95LatencyMs: number | null;
    throughputTps: number | null;
    gpuMemoryPct: number | null;
    fallbackRatePct: number | null;
    errorRatePct: number | null;
    safetyIncidents: number | null;
  };
  createdAt: string | null;
}

function adaptDeploymentRow(raw: unknown): ModelOpsDeploymentRow {
  const r = rec(raw);
  const deploymentId = r.deploymentId ?? r.deployment_id ?? r.id;
  if (typeof deploymentId !== "string" || typeof (r.stage ?? "") !== "string" || r.stage == null) {
    throw new Error("model-ops deployment row shape unrecognized");
  }
  const m = rec(r.metrics);
  const scorecard = r.scorecard == null ? null : typeof r.scorecard === "string" ? r.scorecard : rec(r.scorecard);
  const tutorsRaw = r.eligibleTutors ?? r.eligible_tutors ?? r.tutors;
  const tenantsRaw = r.eligibleTenants ?? r.eligible_tenants ?? r.tenants;
  return {
    deploymentId,
    modelId: str(r.modelId ?? r.model_id, "—"),
    modelVersion: strOrNull(r.modelVersion ?? r.model_version),
    stage: str(r.stage),
    active: r.active === true,
    rolloutPercent: numOrNull(r.rolloutPercent ?? r.rollout_percent),
    artifactDigest: strOrNull(r.artifactDigest ?? r.artifact_digest),
    rollbackTarget: strOrNull(r.rollbackTarget ?? r.rollback_target ?? r.rollbackDeploymentId ?? r.rollback_deployment_id),
    killSwitchEngaged: r.killSwitchEngaged === true || r.kill_switch_engaged === true,
    paused: r.paused === true,
    runtimeImage: strOrNull(r.runtimeImage ?? r.runtime_image),
    gpuPool: strOrNull(r.gpuPool ?? r.gpu_pool),
    replicas: numOrNull(r.replicas),
    eligibleTenants: Array.isArray(tenantsRaw) ? tenantsRaw.map(String) : null,
    eligibleTutors: Array.isArray(tutorsRaw)
      ? (() => {
          const eligible = tutorsRaw.map(String);
          return {
            eligible,
            excluded: TUTOR_OPS_KEYS.filter((k) => !eligible.includes(k)),
          };
        })()
      : null,
    receiptStatus: strOrNull(r.receiptStatus ?? r.receipt_status),
    gatewayRoute: strOrNull(r.gatewayRoute ?? r.gateway_route),
    scorecardRef:
      typeof scorecard === "string"
        ? scorecard
        : scorecard == null
          ? null
          : strOrNull(scorecard.ref ?? scorecard.scorecardRef ?? scorecard.id),
    metrics: {
      activeSessions: numOrNull(m.activeSessions ?? m.active_sessions),
      p95LatencyMs: numOrNull(m.p95LatencyMs ?? m.p95_latency_ms),
      throughputTps: numOrNull(m.throughputTps ?? m.throughput_tps ?? m.tokensPerSecond),
      gpuMemoryPct: numOrNull(m.gpuMemoryPct ?? m.gpu_memory_pct),
      fallbackRatePct: numOrNull(m.fallbackRatePct ?? m.fallback_rate_pct),
      errorRatePct: numOrNull(m.errorRatePct ?? m.error_rate_pct),
      safetyIncidents: numOrNull(m.safetyIncidents ?? m.safety_incidents),
    },
    createdAt: strOrNull(r.createdAt ?? r.created_at ?? r.activatedAt ?? r.activated_at),
  };
}

/** Deployment list ({ deployments: [...] }). Throws on shape drift. */
export function adaptDeploymentRows(w: unknown): ModelOpsDeploymentRow[] {
  return requireList(w, ["deployments"], "deployments").map(adaptDeploymentRow);
}

/**
 * A stage's last completed report reference, for the EXPLICIT empty-stage
 * card ("No active shadow" + last report ref, spec 08). Served by the wire's
 * optional `stageReports` block; an absent block renders the honest "no
 * prior report served" line, never an invented history.
 */
export interface ModelOpsStageReport {
  stage: string;
  ref: string;
  note: string | null;
  at: string | null;
}

/** The deployment-ladder console read: bindings + per-stage report refs. */
export interface ModelOpsDeploymentLadder {
  deployments: ModelOpsDeploymentRow[];
  stageReports: ModelOpsStageReport[];
}

/**
 * Ladder envelope ({ deployments: [...], stageReports?: [...] }). Throws on
 * shape drift of the mandatory deployments list; the stage-report block is
 * optional and preserved as an honest absence when unserved.
 */
export function adaptDeploymentLadder(w: unknown): ModelOpsDeploymentLadder {
  const deployments = adaptDeploymentRows(w); // throws on drift — unknown ≠ empty
  const wire = rec(w);
  const reportsRaw = wire.stageReports ?? wire.stage_reports;
  const stageReports = (Array.isArray(reportsRaw) ? reportsRaw : [])
    .map((raw) => {
      const s = rec(raw);
      return {
        stage: str(s.stage),
        ref: str(s.ref ?? s.reportRef ?? s.report_ref),
        note: strOrNull(s.note),
        at: strOrNull(s.at),
      };
    })
    .filter((s) => s.stage !== "" && s.ref !== "");
  return { deployments, stageReports };
}

/**
 * The 5 ladder columns (spec 08): Registered → Shadow → Staging → Canary →
 * Production. The wire's `offline` stage (model-plane vocabulary) is the
 * design's "Registered" rung. An empty column renders an explicit empty
 * card — never a hidden column.
 */
export const DEPLOYMENT_LADDER_COLUMNS = [
  { key: "registered", label: "Registered", wireStages: ["offline", "registered"] },
  { key: "shadow", label: "Shadow", wireStages: ["shadow"] },
  { key: "staging", label: "Staging", wireStages: ["staging"] },
  { key: "canary", label: "Canary", wireStages: ["canary"] },
  { key: "production", label: "Production", wireStages: ["production"] },
] as const;
export type LadderColumnKey = (typeof DEPLOYMENT_LADDER_COLUMNS)[number]["key"];

export interface LadderColumn {
  key: LadderColumnKey;
  label: string;
  rows: ModelOpsDeploymentRow[];
}

/**
 * Group deployments into the 5 fixed columns. Rows whose stage is outside
 * the ladder vocabulary land in `unlisted` — rendered as themselves with
 * the vocabulary note, never coerced onto a known rung and never dropped.
 */
export function ladderColumns(rows: ModelOpsDeploymentRow[]): {
  columns: LadderColumn[];
  unlisted: ModelOpsDeploymentRow[];
} {
  const known = new Set(DEPLOYMENT_LADDER_COLUMNS.flatMap((c) => c.wireStages as readonly string[]));
  return {
    columns: DEPLOYMENT_LADDER_COLUMNS.map((c) => ({
      key: c.key,
      label: c.label,
      rows: rows.filter((r) => (c.wireStages as readonly string[]).includes(r.stage)),
    })),
    unlisted: rows.filter((r) => !known.has(r.stage)),
  };
}

/** The last report ref for a ladder column, when the wire served one. */
export function stageReportFor(
  reports: ModelOpsStageReport[],
  column: { wireStages: readonly string[]; key: string },
): ModelOpsStageReport | null {
  return (
    reports.find((r) => column.wireStages.includes(r.stage) || r.stage === column.key) ?? null
  );
}

// ---------------------------------------------------------------------------
// Promotion gates (spec 08 — evaluated live before the confirm opens)
// ---------------------------------------------------------------------------

export interface ModelOpsPromotionGate {
  gate: string;
  /** Server's own word; `met`/`pass` are the ONLY met states — anything
   *  else (including an unknown word) counts as unmet, fail closed. */
  state: string;
  /** Measured value backing the verdict, verbatim; null = not served. */
  measured: string | null;
}

/** The promotion-evidence block for one deployment (12-field modal rows 2–6). */
export interface ModelOpsPromotionGates {
  deploymentId: string | null;
  evaluatedAt: string | null;
  scorecardRef: string | null;
  /** Soak evidence verbatim (e.g. "5d 2h of 7d"); null = not served. */
  soak: string | null;
  openIncidents: number | null;
  /** Performance-SLO summary verbatim; null = not served. */
  slo: string | null;
  gates: ModelOpsPromotionGate[];
}

/** Gates envelope ({ gates: [...], … }). Throws on shape drift. */
export function adaptPromotionGates(w: unknown): ModelOpsPromotionGates {
  const wire = rec(w);
  if (!Array.isArray(wire.gates)) {
    throw new Error("model-ops promotion gates wire shape unrecognized");
  }
  return {
    deploymentId: strOrNull(wire.deploymentId ?? wire.deployment_id),
    evaluatedAt: strOrNull(wire.evaluatedAt ?? wire.evaluated_at),
    scorecardRef: strOrNull(wire.scorecardRef ?? wire.scorecard_ref),
    soak: strOrNull(wire.soak ?? wire.soakEvidence ?? wire.soak_evidence),
    openIncidents: numOrNull(wire.openIncidents ?? wire.open_incidents),
    slo: strOrNull(wire.slo ?? wire.performanceSlo ?? wire.performance_slo),
    gates: wire.gates.map((raw) => {
      const g = rec(raw);
      if (typeof (g.gate ?? g.name) !== "string" || typeof g.state !== "string") {
        throw new Error("model-ops promotion gate row shape unrecognized");
      }
      return {
        gate: str(g.gate ?? g.name),
        state: str(g.state),
        measured: strOrNull(g.measured),
      };
    }),
  };
}

/** Gates that are NOT met on this read — an unknown state word is unmet
 *  (fail closed), never silently passed. */
export function unmetPromotionGates(gates: ModelOpsPromotionGates): ModelOpsPromotionGate[] {
  return gates.gates.filter((g) => g.state !== "met" && g.state !== "pass");
}

// ---------------------------------------------------------------------------
// Deployment guarded actions (spec 08 + 04) — pure, unit-testable
// ---------------------------------------------------------------------------

/** The nine guarded ladder actions (spec 08), exactly. */
export const DEPLOYMENT_GUARDED_ACTIONS = [
  "begin_shadow",
  "promote_staging",
  "begin_canary",
  "raise_traffic",
  "halt_canary",
  "promote_production",
  "pause",
  "kill",
  "rollback",
] as const;
export type DeploymentGuardedAction = (typeof DEPLOYMENT_GUARDED_ACTIONS)[number];

/** Actions that use the 12-field promotion modal (gates shown FIRST). */
export const DEPLOYMENT_PROMOTION_ACTIONS: readonly DeploymentGuardedAction[] = [
  "begin_shadow",
  "promote_staging",
  "begin_canary",
  "raise_traffic",
  "promote_production",
];

/** Actions that take a target percent. promote_production is a fixed 100 —
 *  raising canary to 100% IS the production promotion. */
export const DEPLOYMENT_PERCENT_ACTIONS: readonly DeploymentGuardedAction[] = [
  "raise_traffic",
  "promote_production",
];

/** "aivo-educore" → "EDUCORE" (spec 04 phrase family word). */
export function deploymentFamilyWord(modelId: string): string {
  const parts = modelId.split(/[^a-z0-9]+/i).filter(Boolean);
  return (parts[parts.length - 1] ?? modelId).toUpperCase();
}

/** "v1.2.0-awq" → "V1-2-0-AWQ" (spec 04 phrase version word). */
export function deploymentVersionWord(modelVersion: string): string {
  return modelVersion
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
}

/**
 * Typed-phrase arming per action (spec 04): kill → `KILL EDUCORE V1-2-0`,
 * rollback → `ROLLBACK EDUCORE CANARY`, traffic raises (canary→100% IS the
 * production promotion) → `RAISE EDUCORE CANARY`. Null = the action arms on
 * reason (+ approver where demanded) alone.
 */
export function deploymentTypedPhrase(
  action: DeploymentGuardedAction,
  row: { modelId: string; modelVersion: string | null; stage: string },
): string | null {
  const family = deploymentFamilyWord(row.modelId);
  const stageWord = row.stage.toUpperCase();
  if (action === "kill") {
    return `KILL ${family} ${deploymentVersionWord(row.modelVersion ?? row.stage)}`;
  }
  if (action === "rollback") return `ROLLBACK ${family} ${stageWord}`;
  if (action === "raise_traffic" || action === "promote_production") {
    return `RAISE ${family} ${stageWord}`;
  }
  return null;
}

/**
 * Step-up operation key per action — kill-class vs stage/rollout writes
 * (the tutor-ops split). Every ladder action is step-up guarded server-side.
 */
export function deploymentStepUpKey(action: DeploymentGuardedAction): string {
  return action === "kill" ? "model_deployment.kill" : "model_deployment.stage.write";
}

/** Resulting audit event per action (spec 05 event map) — field 12 of the
 *  promotion modal contract, shown BEFORE execution, verbatim. */
export const DEPLOYMENT_ACTION_AUDIT_EVENT: Record<DeploymentGuardedAction, string> = {
  begin_shadow: "deployment.shadow.started",
  promote_staging: "deployment.promoted",
  begin_canary: "deployment.promoted",
  raise_traffic: "deployment.traffic.raised",
  halt_canary: "deployment.traffic.halted",
  promote_production: "deployment.traffic.raised",
  pause: "deployment.paused",
  kill: "deployment.killed",
  rollback: "deployment.rolled_back",
};

// ---------------------------------------------------------------------------
// Tutor readiness extras (spec 09) — rides the existing TutorOpsRow
// ---------------------------------------------------------------------------

import { TUTOR_OPS_KEYS, type TutorOpsRow } from "./tutor-ops-shared";

/** 7-day serving-route mix in percent; null = no traffic / not measured. */
export interface RouteMix {
  selfPct: number;
  hostedPct: number;
  deterministicPct: number;
}

/**
 * Derive the route mix from the readiness row's REAL 7-day servingModes
 * aggregate (contract keys aivo_self_hosted / hosted_fallback /
 * deterministic_fallback). Returns null when there was no traffic or the
 * aggregate is absent — an honest em-dash, never an invented 100/0/0.
 */
export function routeMixFromServingModes(
  servingModes: Record<string, number>,
  noTraffic: boolean,
): RouteMix | null {
  if (noTraffic) return null;
  const self = servingModes["aivo_self_hosted"] ?? 0;
  const hosted = servingModes["hosted_fallback"] ?? 0;
  const det = servingModes["deterministic_fallback"] ?? 0;
  const total = self + hosted + det;
  if (total <= 0) return null;
  return {
    selfPct: (self / total) * 100,
    hostedPct: (hosted / total) * 100,
    deterministicPct: (det / total) * 100,
  };
}

/** The model-ops tutor-readiness row: TutorOpsRow + model-plane extras. */
export interface ModelOpsTutorRow extends TutorOpsRow {
  /** EduCore scorecard reference when the ops API serves one; null = none. */
  educoreScorecardRef: string | null;
  routeMix: RouteMix | null;
}

/**
 * Lift an adapted TutorOpsRow into the model-ops readiness view. Purely
 * derived from fields the readiness API actually serves — no new wire read.
 */
export function toModelOpsTutorRow(row: TutorOpsRow): ModelOpsTutorRow {
  const raw = row as TutorOpsRow & { educoreScorecardRef?: unknown };
  return {
    ...row,
    educoreScorecardRef:
      typeof raw.educoreScorecardRef === "string" ? raw.educoreScorecardRef : null,
    routeMix: routeMixFromServingModes(row.metrics.servingModes, row.metrics.noTraffic),
  };
}

// ---------------------------------------------------------------------------
// Tutor readiness plane joins (spec 09) — pure, unit-testable. Every join is
// a tri-state: a FAILED sibling read renders "unread" (unknown, never a
// pass, never an absence), a successful read with no row for the tutor is an
// explicit "missing" (blocking where certification is concerned), and only a
// served row renders data.
// ---------------------------------------------------------------------------

/** Dataset-readiness cell for one tutor, joined from the coverage matrix. */
export type TutorDatasetCell =
  | { kind: "unread" }
  | { kind: "missing" }
  | { kind: "state"; state: CoverageFloorState; failures: string[] };

export function tutorDatasetCell(
  coverage: ModelOpsCoverageRow[] | null,
  tutorKey: string,
): TutorDatasetCell {
  if (coverage == null) return { kind: "unread" };
  const row = coverage.find((c) => c.tutorKey === tutorKey);
  if (row == null) return { kind: "missing" };
  return { kind: "state", state: coverageFloorState(row), failures: coverageFloorFailures(row) };
}

/**
 * The EduCore scorecard governing the serving plane: the scorecard whose
 * artifact digest matches the highest-stage ACTIVE deployment (ladder order),
 * else — when the serving join cannot be made — the most recently evaluated
 * scorecard. Null when the scorecards read failed or served nothing.
 */
export function educoreServingScorecard(
  scorecards: ModelOpsScorecardRow[] | null,
  deployments: ModelOpsDeploymentRow[] | null,
): ModelOpsScorecardRow | null {
  if (scorecards == null || scorecards.length === 0) return null;
  if (deployments != null) {
    const order = MODEL_OPS_DEPLOYMENT_STAGES as readonly string[];
    const active = deployments
      .filter((d) => d.active && d.artifactDigest != null)
      .sort((a, b) => order.indexOf(b.stage) - order.indexOf(a.stage));
    for (const d of active) {
      const match = scorecards.find((s) => s.artifactDigest === d.artifactDigest);
      if (match) return match;
    }
  }
  return [...scorecards].sort((a, b) =>
    (b.evaluatedAt ?? "").localeCompare(a.evaluatedAt ?? ""),
  )[0];
}

/** Per-tutor scorecard verdict cell (tri-state — missing is BLOCKING). */
export type TutorVerdictCell =
  | { kind: "unread" }
  | { kind: "missing"; scorecardId: string }
  | { kind: "verdict"; verdict: string; scorecardId: string };

export function tutorScorecardCell(
  scorecard: ModelOpsScorecardRow | null,
  tutorKey: string,
): TutorVerdictCell {
  if (scorecard == null) return { kind: "unread" };
  const verdict = scorecard.perTutorVerdicts[tutorKey];
  if (verdict == null) return { kind: "missing", scorecardId: scorecard.scorecardId };
  return { kind: "verdict", verdict, scorecardId: scorecard.scorecardId };
}

/** Serving-route cell for one tutor from the APPLIED routing policy. */
export type TutorRouteCell =
  | { kind: "unread" }
  | { kind: "no_applied_policy" }
  | { kind: "no_rule" }
  | { kind: "route"; primaryRef: string | null; specialistRef: string | null };

/**
 * Join the applied routing policy onto one tutor: the first ENABLED rule
 * whose tutorScope names the tutor (an empty scope means every tutor).
 * `specialistRef` stays null when no specialist deployment is pinned — the
 * matrix renders "no specialist" only from that served absence.
 */
export function tutorRouteCell(
  policies: ModelOpsRoutingPolicy[] | null,
  tutorKey: string,
): TutorRouteCell {
  if (policies == null) return { kind: "unread" };
  const applied = policies.find((p) => p.state === "applied");
  if (applied == null) return { kind: "no_applied_policy" };
  const rule = applied.rules.find(
    (r) => r.enabled && (r.tutorScope.length === 0 || r.tutorScope.includes(tutorKey)),
  );
  if (rule == null) return { kind: "no_rule" };
  return {
    kind: "route",
    primaryRef: rule.primaryDeploymentRef,
    specialistRef: rule.specialistDeploymentRef,
  };
}

/**
 * Blocking evidence for one tutor row — machine-readable codes the row names
 * beside its red tint (spec 09: "a blocked tutor row tints red and names the
 * blocking evidence, e.g. EVAL_NOT_RUN_CADENCE"). Derived ONLY from served
 * evidence: the readiness row's own reason codes, an engaged kill switch, a
 * disabled lifecycle state, a traffic-blocking (or missing) scorecard
 * verdict, and a measurably below-floor dataset. An UNREAD sibling feed adds
 * no evidence — unknown is not blocked, and it is not clear either.
 */
export function tutorBlockEvidence(
  row: ModelOpsTutorRow,
  verdict: TutorVerdictCell,
  dataset: TutorDatasetCell,
): string[] {
  const key = row.tutorKey.toUpperCase();
  const evidence: string[] = [];
  if (row.control.killSwitch) evidence.push(`KILL_SWITCH_${key}`);
  if (row.readinessState === "disabled") evidence.push(`DISABLED_${key}`);
  for (const code of row.reasonCodes) evidence.push(code.toUpperCase());
  if (verdict.kind === "verdict" && isTrafficBlockingVerdict(verdict.verdict)) {
    evidence.push(`EVAL_${verdict.verdict.toUpperCase()}_${key}`);
  }
  if (verdict.kind === "missing") evidence.push(`EVAL_NO_VERDICT_${key}`);
  if (dataset.kind === "state" && dataset.state === "below_floor") {
    evidence.push(`DATASET_BELOW_FLOOR_${key}`);
  }
  return evidence;
}

/** Exact production-ready count — the aggregate banner input (spec 09). */
export function tutorReadyCount(tutors: ModelOpsTutorRow[]): { ready: number; total: number } {
  return {
    ready: tutors.filter((t) => t.readinessState === "production").length,
    total: tutors.length,
  };
}

// ---------------------------------------------------------------------------
// Routing policy (ModelRoutingPolicy / ModelRoutingRule)
// ---------------------------------------------------------------------------

export interface ModelOpsRoutingRule {
  taskClass: string;
  tutorScope: string[];
  primaryDeploymentRef: string | null;
  specialistDeploymentRef: string | null;
  fallbackSequence: string[];
  /** Predicates verbatim — the closed allowlist is validated server-side
   *  AND mirrored client-side (`mirrorValidateRoutingRules`). */
  predicates: { attribute: string; operator: string; value: string }[];
  /** Rollout reference as served (e.g. a deployment/canary ref); null = not served. */
  rolloutRef: string | null;
  /** Tenant policy overlay one-liner verbatim; null = not served. */
  tenantOverlay: string | null;
  latencyBudgetMs: number | null;
  tokenBudget: number | null;
  enabled: boolean;
}

export interface ModelOpsRoutingPolicy {
  policyVersion: string;
  state: string;
  rules: ModelOpsRoutingRule[];
  draftedBy: string | null;
  draftedAt: string | null;
  appliedBy: string | null;
  appliedAt: string | null;
}

function adaptRoutingPolicy(raw: unknown): ModelOpsRoutingPolicy {
  const r = rec(raw);
  if (typeof (r.policyVersion ?? r.policy_version) !== "string" || !Array.isArray(r.rules)) {
    throw new Error("model-ops routing policy wire shape unrecognized");
  }
  return {
    policyVersion: str(r.policyVersion ?? r.policy_version),
    state: str(r.state, "draft"),
    rules: r.rules.map((raw2) => {
      const rule = rec(raw2);
      return {
        taskClass: str(rule.taskClass ?? rule.task_class),
        tutorScope: strArr(rule.tutorScope ?? rule.tutor_scope),
        primaryDeploymentRef: strOrNull(rule.primaryDeploymentRef ?? rule.primary_deployment_ref),
        specialistDeploymentRef: strOrNull(rule.specialistDeploymentRef ?? rule.specialist_deployment_ref),
        fallbackSequence: strArr(rule.fallbackSequence ?? rule.fallback_sequence),
        predicates: (Array.isArray(rule.predicates) ? rule.predicates : []).map((raw3) => {
          const p = rec(raw3);
          return { attribute: str(p.attribute), operator: str(p.operator), value: str(p.value) };
        }),
        rolloutRef: strOrNull(rule.rolloutRef ?? rule.rollout_ref),
        tenantOverlay: strOrNull(rule.tenantOverlay ?? rule.tenant_overlay ?? rule.tenantPolicyOverlay),
        latencyBudgetMs: numOrNull(rule.latencyBudgetMs ?? rule.latency_budget_ms),
        tokenBudget: numOrNull(rule.tokenBudget ?? rule.token_budget),
        enabled: rule.enabled === true,
      };
    }),
    draftedBy: strOrNull(r.draftedBy ?? r.drafted_by),
    draftedAt: strOrNull(r.draftedAt ?? r.drafted_at),
    appliedBy: strOrNull(r.appliedBy ?? r.applied_by),
    appliedAt: strOrNull(r.appliedAt ?? r.applied_at),
  };
}

/** Routing policies ({ policies: [...] } or { policy: {...} }). Throws. */
export function adaptRoutingPolicies(w: unknown): ModelOpsRoutingPolicy[] {
  const wire = rec(w);
  if (Array.isArray(wire.policies)) return wire.policies.map(adaptRoutingPolicy);
  if (wire.policy != null && typeof wire.policy === "object") return [adaptRoutingPolicy(wire.policy)];
  throw new Error("model-ops routing policies wire shape unrecognized");
}

/**
 * The ONLY attributes a routing predicate may test — display mirror of
 * ALLOWED_ROUTING_PREDICATE_ATTRIBUTES (educore-production.ts). Sensitive
 * attributes are structurally unrepresentable; the server validator
 * additionally fails closed on ANY unknown attribute string.
 */
export const ROUTING_PREDICATE_ALLOWLIST = [
  "tenant_id",
  "rollout_cohort",
  "runtime_health",
  "latency_budget_ms",
  "token_budget",
  "deployment_readiness",
] as const;

/** Task classes that may never name a specialist route (IEP_TASK_CLASSES). */
export const IEP_TASK_CLASS_WORDS = [
  "iep_evidence_summary",
  "iep_recommendation_draft",
] as const;

/** Display words for the fallback chips, self-hosted → hosted → deterministic. */
export const SERVING_ROUTE_KIND_LABELS: Record<string, string> = {
  aivo_self_hosted: "self-hosted",
  hosted_fallback: "hosted",
  deterministic_fallback: "deterministic",
};

/**
 * CLIENT MIRROR of the server's routing-policy validator
 * (validateModelRoutingPolicy): closed predicate allowlist (sensitive and
 * unknown attributes fail closed), no specialist on IEP task classes, every
 * fallback chain ends deterministic, tutor keys from the exact 14-key list.
 * The server validates again on draft AND on apply — this mirror only lets
 * the operator see the rejection before the round-trip; its words track the
 * server's issue codes.
 */
export function mirrorValidateRoutingRules(rules: ModelOpsRoutingRule[]): string[] {
  const issues: string[] = [];
  rules.forEach((rule, i) => {
    for (const p of rule.predicates) {
      if (!(ROUTING_PREDICATE_ALLOWLIST as readonly string[]).includes(p.attribute)) {
        issues.push(
          `routing_predicate_attribute_forbidden: rules[${i}] predicate attribute "${p.attribute}" is not in the closed allowlist — sensitive attributes are unrepresentable and unknown attributes fail closed`,
        );
      }
    }
    if (
      (IEP_TASK_CLASS_WORDS as readonly string[]).includes(rule.taskClass) &&
      rule.specialistDeploymentRef != null
    ) {
      issues.push(
        `routing_iep_specialist_forbidden: rules[${i}] — IEP task classes never route to specialist models`,
      );
    }
    if (rule.fallbackSequence[rule.fallbackSequence.length - 1] !== "deterministic_fallback") {
      issues.push(
        `routing_fallback_chain_open: rules[${i}] — fallbackSequence must end in deterministic_fallback`,
      );
    }
    for (const tutor of rule.tutorScope) {
      if (!(TUTOR_OPS_KEYS as readonly string[]).includes(tutor)) {
        issues.push(`routing_unknown_tutor: rules[${i}] — unknown tutor key "${tutor}"`);
      }
    }
  });
  return issues;
}

/**
 * A blocked route as the serving plane represents it (spec 10): the rule is
 * disabled AND admits no model traffic — no primary ref, deterministic-only
 * fallback. Derived from real rule fields only; the row renders BLOCKED with
 * a red tint and the deterministic-only chip.
 */
export function isBlockedRoutingRule(rule: ModelOpsRoutingRule): boolean {
  return (
    !rule.enabled &&
    rule.primaryDeploymentRef == null &&
    rule.fallbackSequence.length === 1 &&
    rule.fallbackSequence[0] === "deterministic_fallback"
  );
}

/** Stable identity of a rule inside a policy: task class + tutor scope. */
export function routingRuleKey(rule: ModelOpsRoutingRule): string {
  return `${rule.taskClass} · ${rule.tutorScope.length === 0 ? "all tutors" : rule.tutorScope.join("+")}`;
}

/** One-line text form of a rule — diffs are text, order stated (spec 06). */
export function routingRuleLine(rule: ModelOpsRoutingRule): string {
  return [
    `primary ${rule.primaryDeploymentRef ?? "—"}`,
    `specialist ${rule.specialistDeploymentRef ?? "—"}`,
    `fallback ${rule.fallbackSequence.join(" → ") || "—"}`,
    `predicates ${rule.predicates.map((p) => `${p.attribute} ${p.operator} ${p.value}`).join(", ") || "—"}`,
    `latency ${rule.latencyBudgetMs ?? "—"}ms`,
    `tokens ${rule.tokenBudget ?? "—"}`,
    rule.enabled ? "enabled" : "disabled",
  ].join(" · ");
}

export interface RoutingDiff {
  added: { key: string; line: string }[];
  removed: { key: string; line: string }[];
  changed: { key: string; before: string; after: string }[];
}

/** Rule-level diff between two policies (draft → validate → DIFF → …). */
export function diffRoutingRules(
  from: ModelOpsRoutingRule[],
  to: ModelOpsRoutingRule[],
): RoutingDiff {
  const fromMap = new Map(from.map((r) => [routingRuleKey(r), r]));
  const toMap = new Map(to.map((r) => [routingRuleKey(r), r]));
  const diff: RoutingDiff = { added: [], removed: [], changed: [] };
  for (const [key, rule] of toMap) {
    const prev = fromMap.get(key);
    if (prev == null) {
      diff.added.push({ key, line: routingRuleLine(rule) });
    } else if (routingRuleLine(prev) !== routingRuleLine(rule)) {
      diff.changed.push({ key, before: routingRuleLine(prev), after: routingRuleLine(rule) });
    }
  }
  for (const [key, rule] of fromMap) {
    if (!toMap.has(key)) diff.removed.push({ key, line: routingRuleLine(rule) });
  }
  return diff;
}

/**
 * Extract the server's own rejection issues, verbatim, from an error body —
 * FastAPI's `{ detail: { error, issues } }` and the flattened `{ error,
 * issues }` both. Empty array = the body carried no issue list (the caller
 * shows the raw error word instead — never a paraphrase).
 */
export function extractWireIssues(body: unknown): string[] {
  const wire = rec(body);
  const detail = rec(wire.detail);
  const issues = Array.isArray(wire.issues)
    ? wire.issues
    : Array.isArray(detail.issues)
      ? detail.issues
      : [];
  return issues.map(String);
}

// ---------------------------------------------------------------------------
// Capacity snapshot (ModelCapacitySnapshot — every metric nullable)
// ---------------------------------------------------------------------------

export interface ModelOpsCapacityPool {
  pool: string;
  gpuType: string | null;
  gpuCount: number;
  state: string;
  queuedJobs: number | null;
  utilizationPct: number | null;
  gpuMemoryUsedPct: number | null;
  costMonthToDateUsd: number | null;
}

export interface ModelOpsCapacitySnapshot {
  snapshotId: string;
  plane: string;
  capturedAt: string | null;
  pools: ModelOpsCapacityPool[];
  inference: {
    replicas: number | null;
    kvCacheUtilizationPct: number | null;
    queueDepthP95: number | null;
    timeToFirstTokenMs: number | null;
    interTokenLatencyMs: number | null;
    tokensPerSecond: number | null;
    concurrentRequests: number | null;
    fallbackRatePct: number | null;
    costPer1kTokensSelfHostedUsd: number | null;
    costPer1kTokensHostedUsd: number | null;
  } | null;
  warnings: string[];
}

function adaptCapacitySnapshot(raw: unknown): ModelOpsCapacitySnapshot {
  const r = rec(raw);
  if (typeof r.plane !== "string" || !Array.isArray(r.pools)) {
    throw new Error("model-ops capacity snapshot wire shape unrecognized");
  }
  const inf = r.inference == null ? null : rec(r.inference);
  return {
    snapshotId: str(r.snapshotId ?? r.snapshot_id, `${r.plane}-snapshot`),
    plane: r.plane,
    capturedAt: strOrNull(r.capturedAt ?? r.captured_at),
    pools: r.pools.map((raw2) => {
      const p = rec(raw2);
      return {
        pool: str(p.pool),
        gpuType: strOrNull(p.gpuType ?? p.gpu_type),
        gpuCount: num(p.gpuCount ?? p.gpu_count),
        state: str(p.state, "unavailable"),
        // null preserved: a failed pool read is NOT an idle pool.
        queuedJobs: numOrNull(p.queuedJobs ?? p.queued_jobs),
        utilizationPct: numOrNull(p.utilizationPct ?? p.utilization_pct),
        gpuMemoryUsedPct: numOrNull(p.gpuMemoryUsedPct ?? p.gpu_memory_used_pct),
        costMonthToDateUsd: numOrNull(p.costMonthToDateUsd ?? p.cost_month_to_date_usd),
      };
    }),
    inference:
      inf == null
        ? null
        : {
            replicas: numOrNull(inf.replicas),
            kvCacheUtilizationPct: numOrNull(inf.kvCacheUtilizationPct),
            queueDepthP95: numOrNull(inf.queueDepthP95),
            timeToFirstTokenMs: numOrNull(inf.timeToFirstTokenMs),
            interTokenLatencyMs: numOrNull(inf.interTokenLatencyMs ?? inf.inter_token_latency_ms),
            tokensPerSecond: numOrNull(inf.tokensPerSecond),
            concurrentRequests: numOrNull(inf.concurrentRequests ?? inf.concurrent_requests),
            fallbackRatePct: numOrNull(inf.fallbackRatePct),
            costPer1kTokensSelfHostedUsd: numOrNull(inf.costPer1kTokensSelfHostedUsd),
            costPer1kTokensHostedUsd: numOrNull(inf.costPer1kTokensHostedUsd),
          },
    warnings: strArr(r.warnings),
  };
}

/** Capacity snapshots ({ snapshots: [...] }, one per plane). Throws. */
export function adaptCapacitySnapshots(w: unknown): ModelOpsCapacitySnapshot[] {
  return requireList(w, ["snapshots", "planes"], "capacity").map(adaptCapacitySnapshot);
}

/**
 * Display meta for the 7 conservative capacity warnings (spec 11). Tone is
 * warn or danger only — a capacity warning is never neutral, and it renders
 * even while every SLO is green (e.g. zero failover replicas on a healthy
 * pool). An unlisted wire warning falls back to warn with a vocabulary note.
 */
export const CAPACITY_WARNING_META: Record<
  (typeof CAPACITY_WARNING_WORDS)[number],
  { word: string; tone: "warn" | "danger" }
> = {
  capacity_constrained: { word: "capacity constrained", tone: "warn" },
  no_failover_capacity: { word: "no failover capacity", tone: "warn" },
  gpu_unavailable: { word: "GPU unavailable", tone: "danger" },
  storage_nearing_limit: { word: "storage nearing limit", tone: "warn" },
  autoscaling_blocked: { word: "autoscaling blocked", tone: "warn" },
  model_cannot_fit: { word: "model cannot fit", tone: "danger" },
  cost_guard_exceeded: { word: "cost guard exceeded", tone: "danger" },
};

export function capacityWarningMeta(w: string): { word: string; tone: "warn" | "danger"; known: boolean } {
  const meta = CAPACITY_WARNING_META[w as (typeof CAPACITY_WARNING_WORDS)[number]];
  if (meta) return { ...meta, known: true };
  return { word: w.replace(/_/g, " "), tone: "warn", known: false };
}

/**
 * Order served snapshots into the fixed three-plane frame (training ·
 * evaluation · inference — spec 11: the planes NEVER merge into one number).
 * Every plane position is present in the result: a plane the wire did not
 * serve appears as `snapshot: null` — an explicit absence, never folded into
 * a neighbour. Snapshots for unknown planes are appended verbatim at the end
 * so a served read is never silently dropped.
 */
export function capacityPlaneFrame(
  snapshots: ModelOpsCapacitySnapshot[],
): { plane: string; snapshot: ModelOpsCapacitySnapshot | null }[] {
  const frame: { plane: string; snapshot: ModelOpsCapacitySnapshot | null }[] =
    CAPACITY_PLANE_WORDS.map((plane) => ({
      plane,
      snapshot: snapshots.find((s) => s.plane === plane) ?? null,
    }));
  for (const s of snapshots) {
    if (!(CAPACITY_PLANE_WORDS as readonly string[]).includes(s.plane)) {
      frame.push({ plane: s.plane, snapshot: s });
    }
  }
  return frame;
}

// ---------------------------------------------------------------------------
// Incidents (spec 12)
// ---------------------------------------------------------------------------

/**
 * The 17-type incident vocabulary (spec 12), transcribed word for word.
 * Display-only mirror — an unlisted wire type renders as itself with the
 * "not in the vocabulary" treatment, never coerced onto a known type.
 */
export const MODEL_OPS_INCIDENT_TYPES = [
  "safety_regression",
  "pii_exposure",
  "cross_tenant_concern",
  "prompt_injection_breach",
  "curriculum_hallucination",
  "invalid_action",
  "fabricated_tool_result",
  "model_outage",
  "gpu_outage",
  "latency_breach",
  "fallback_spike",
  "corrupted_artifact",
  "digest_mismatch",
  "revoked_dataset",
  "revoked_base",
  "license_change",
  "failed_rollback",
] as const;
export type ModelOpsIncidentType = (typeof MODEL_OPS_INCIDENT_TYPES)[number];

/** Severity ladder (SEV-1 worst). Tones pair with the word, never alone. */
export const INCIDENT_SEVERITIES = ["SEV-1", "SEV-2", "SEV-3", "SEV-4"] as const;
export const INCIDENT_SEVERITY_TONES: Record<string, ModelOpsTone> = {
  "SEV-1": "danger",
  "SEV-2": "danger",
  "SEV-3": "warn",
  "SEV-4": "neutral",
};

/** Incident lifecycle tones — open is never neutral. */
export const INCIDENT_STATE_TONES: Record<string, ModelOpsTone> = {
  open: "danger",
  mitigated: "warn",
  resolved: "ok",
};

/** One operator action on the incident record — each carries its receipt ref. */
export interface ModelOpsIncidentAction {
  at: string;
  action: string;
  actor: string | null;
  /** null = the incident service recorded no receipt — shown as an absence. */
  receiptRef: string | null;
}

export interface ModelOpsIncidentRow {
  incidentId: string;
  severity: string;
  state: string;
  title: string;
  incidentType: string | null;
  modelVersion: string | null;
  artifactDigest: string | null;
  tutorKey: string | null;
  tenantCount: number | null;
  /** Aggregate active-session impact — live read or null (never zero). */
  sessionImpact: number | null;
  killSwitchEngaged: boolean;
  rollbackTarget: string | null;
  /** Whether the rollback was actually taken; null = not recorded. */
  rollbackTaken: boolean | null;
  openedAt: string | null;
  /** System vs operator events, UTC — actorKind verbatim from the wire. */
  timeline: { at: string; text: string; actorKind: string | null }[];
  /** Operator actions, each with its receipt ref (spec 12). */
  operatorActions: ModelOpsIncidentAction[];
  /** Evidence refs — trace slices, digests. Empty = none recorded. */
  evidence: string[];
  /** Learner-impact continuity statement, verbatim from the record;
   *  null = not recorded — which is an absence, NOT "no impact". */
  learnerImpact: string | null;
  mitigation: string | null;
  resolution: string | null;
  /** Post-incident review ref — required before related traffic raises resume. */
  pirRef: string | null;
}

function adaptIncidentRow(raw: unknown): ModelOpsIncidentRow {
  const r = rec(raw);
  const incidentId = r.incidentId ?? r.incident_id ?? r.id;
  if (typeof incidentId !== "string" || typeof (r.state ?? r.status) !== "string") {
    throw new Error("model-ops incident row shape unrecognized");
  }
  return {
    incidentId,
    severity: str(r.severity, "—"),
    state: str(r.state ?? r.status),
    title: str(r.title, incidentId),
    incidentType: strOrNull(r.incidentType ?? r.type),
    modelVersion: strOrNull(r.modelVersion ?? r.model_version),
    artifactDigest: strOrNull(r.artifactDigest ?? r.artifact_digest),
    tutorKey: strOrNull(r.tutorKey ?? r.tutor_key),
    tenantCount: numOrNull(r.tenantCount ?? r.tenant_count),
    sessionImpact: numOrNull(r.sessionImpact ?? r.session_impact),
    killSwitchEngaged: r.killSwitchEngaged === true || r.kill_switch_engaged === true,
    rollbackTarget: strOrNull(r.rollbackTarget ?? r.rollback_target),
    // Tri-state on purpose: "not recorded" must not render as "not taken".
    rollbackTaken: boolOrNull(r.rollbackTaken ?? r.rollback_taken),
    openedAt: strOrNull(r.openedAt ?? r.opened_at),
    timeline: (Array.isArray(r.timeline) ? r.timeline : []).map((raw2) => {
      const t = rec(raw2);
      return { at: str(t.at), text: str(t.text), actorKind: strOrNull(t.actorKind ?? t.actor_kind) };
    }),
    operatorActions: (Array.isArray(r.operatorActions ?? r.operator_actions)
      ? ((r.operatorActions ?? r.operator_actions) as unknown[])
      : []
    ).map((raw2) => {
      const a = rec(raw2);
      return {
        at: str(a.at),
        action: str(a.action ?? a.text),
        actor: strOrNull(a.actor),
        receiptRef: strOrNull(a.receiptRef ?? a.receipt_ref),
      };
    }),
    evidence: strArr(r.evidence),
    learnerImpact: strOrNull(r.learnerImpact ?? r.learner_impact),
    mitigation: strOrNull(r.mitigation),
    resolution: strOrNull(r.resolution),
    pirRef: strOrNull(r.pirRef ?? r.pir_ref),
  };
}

/** Incident list ({ incidents: [...] }). Throws on shape drift. */
export function adaptIncidentRows(w: unknown): ModelOpsIncidentRow[] {
  return requireList(w, ["incidents"], "incidents").map(adaptIncidentRow);
}

/** Incident detail ({ incident: {...} }). Throws on shape drift. */
export function adaptIncidentDetail(w: unknown): ModelOpsIncidentRow {
  const wire = rec(w);
  if (wire.incident == null || typeof wire.incident !== "object") {
    throw new Error("model-ops incident detail wire shape unrecognized");
  }
  return adaptIncidentRow(wire.incident);
}

// ---------------------------------------------------------------------------
// Audit events (spec 12 — immutable, signature-chained)
// ---------------------------------------------------------------------------

export interface ModelOpsAuditEvent {
  eventId: string;
  at: string;
  actor: string;
  actorRole: string | null;
  /** "human" | "service" as the audit service reports it; null = not served.
   *  Human vs service actors are DISTINGUISHED, never guessed from the name. */
  actorKind: string | null;
  action: string;
  target: string | null;
  before: string | null;
  after: string | null;
  reason: string | null;
  correlationId: string | null;
  receiptRef: string | null;
  /** Signature state as the audit service reports it — never assumed. */
  signatureState: string | null;
}

function adaptAuditEvent(raw: unknown): ModelOpsAuditEvent {
  const r = rec(raw);
  const eventId = r.eventId ?? r.event_id ?? r.id;
  if (typeof eventId !== "string" || typeof (r.action ?? "") !== "string" || r.action == null) {
    throw new Error("model-ops audit event wire shape unrecognized");
  }
  return {
    eventId,
    at: str(r.at ?? r.timestamp ?? r.created_at),
    actor: str(r.actor, "—"),
    actorRole: strOrNull(r.actorRole ?? r.role),
    actorKind: strOrNull(r.actorKind ?? r.actor_kind),
    action: str(r.action),
    target: strOrNull(r.target),
    before: strOrNull(r.before),
    after: strOrNull(r.after),
    reason: strOrNull(r.reason),
    correlationId: strOrNull(r.correlationId ?? r.correlation_id),
    receiptRef: strOrNull(r.receiptRef ?? r.receipt_ref),
    signatureState: strOrNull(r.signatureState ?? r.signature_state),
  };
}

/** Audit event list ({ events: [...] }). Throws on shape drift. */
export function adaptAuditEvents(w: unknown): ModelOpsAuditEvent[] {
  return requireList(w, ["events"], "audit events").map(adaptAuditEvent);
}

/**
 * Chain-verification status as the audit service reports it. `state` stays
 * null when the service did not answer — the header then says verification is
 * UNAVAILABLE (not intact, not broken), never assumes "verified".
 */
export interface ModelOpsAuditChain {
  state: string | null;
  deliveryFailures30d: number | null;
}

/** The audit console read: one page of events + chain status + server total. */
export interface ModelOpsAuditFeed {
  events: ModelOpsAuditEvent[];
  chain: ModelOpsAuditChain;
  /** Server-reported total across the cursor; null = not served (never the
   *  page length restated as a total). */
  total: number | null;
}

/**
 * Audit feed ({ events: [...], chain?: {...}, total? }). Throws on shape
 * drift (the events list is mandatory); the chain block and total are
 * optional and preserved as honest absences when unserved.
 */
export function adaptAuditFeed(w: unknown): ModelOpsAuditFeed {
  const events = adaptAuditEvents(w); // throws on drift — unknown ≠ empty
  const wire = rec(w);
  const chain = rec(wire.chain);
  return {
    events,
    chain: {
      state: strOrNull(chain.state ?? wire.chainState ?? wire.chain_state),
      deliveryFailures30d: numOrNull(
        chain.deliveryFailures30d ?? chain.delivery_failures_30d ?? wire.deliveryFailures30d,
      ),
    },
    total: numOrNull(wire.total),
  };
}

// ---------------------------------------------------------------------------
// Digest display helper (DigestCode twin — pure for tests)
// ---------------------------------------------------------------------------

/**
 * Truncate a sha256 digest for display: `sha256:9e41c7…d2` (prototype
 * anatomy). Non-digest strings return unchanged; the FULL value always
 * travels in the title attribute of DigestCode.
 */
export function truncateDigest(digest: string): string {
  const m = digest.match(/^(sha256:)([0-9a-f]{8,})$/i);
  if (!m) return digest;
  return `${m[1]}${m[2].slice(0, 6)}…${m[2].slice(-2)}`;
}
