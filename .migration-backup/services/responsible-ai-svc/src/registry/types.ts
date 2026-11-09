/**
 * Responsible-AI model registry domain types.
 *
 * These back the platform-admin "Responsible AI Console" (Sprint 7):
 * a registry of every model in use, its safety policies, evaluation
 * results, incidents, per-tenant opt-outs and usage aggregates. The
 * shapes are intentionally aligned with the NIST AI RMF "Govern"
 * function so model cards can be rendered without a second mapping.
 */

export type ModelStatus = "draft" | "active" | "deprecated" | "retired";
export type ModelModality = "text" | "vision" | "speech" | "multimodal" | "embedding";

export interface ModelOwner {
  team: string;
  contact: string;
}

/** A registered model. Versions and the model card hang off the id. */
export interface ModelRecord {
  id: string;
  name: string;
  provider: string;
  modality: ModelModality;
  status: ModelStatus;
  owner: ModelOwner;
  intendedUse: string;
  /** NIST AI RMF GOVERN: documented out-of-scope / prohibited uses. */
  outOfScopeUse: string;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModelVersion {
  id: string;
  modelId: string;
  version: string;
  releasedAt: string;
  changelog: string;
  /** SHA-256 (or provider revision) for provenance / reproducibility. */
  provenanceHash: string;
}

/**
 * Model card. Markdown body plus the structured NIST AI RMF GOVERN
 * fields the DoD requires. `metadata` is rendered alongside the body.
 */
export interface ModelCard {
  modelId: string;
  markdown: string;
  metadata: {
    // GOVERN 1: policies, processes, accountability
    accountableOwner: string;
    riskTier: "low" | "limited" | "high" | "unacceptable";
    // GOVERN 2: documented roles & responsibilities
    intendedUse: string;
    outOfScopeUse: string;
    // GOVERN 3: workforce diversity / human oversight
    humanOversight: string;
    // GOVERN 4: org culture / incident escalation
    incidentEscalation: string;
    // GOVERN 5: stakeholder engagement
    stakeholders: string[];
    // GOVERN 6: supply-chain / third-party provenance
    provenance: string;
    trainingDataSummary: string;
    knownLimitations: string[];
    euAiActClassification: string;
    lastReviewedAt: string;
  };
}

export type PolicyScopeLevel = "platform" | "district" | "tenant";

/**
 * A safety policy. Policies stack platform → district → tenant; the
 * most specific scope that defines a field wins (see policy-resolution).
 */
export interface PolicyRecord {
  id: string;
  name: string;
  scopeLevel: PolicyScopeLevel;
  /** Null for platform-level (applies to all). */
  scopeId: string | null;
  contentSafety: {
    blockedCategories: string[];
    maxSeverity: "low" | "medium" | "high";
  };
  ageGating: {
    minAge: number | null;
    requireGuardianConsent: boolean;
  };
  regionRestrictions: {
    /** ISO-3166 alpha-2 country codes allowed; empty = all. */
    allowedRegions: string[];
    blockedRegions: string[];
  };
  enabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface EffectivePolicy {
  tenantId: string;
  modelId: string;
  allowed: boolean;
  /** When blocked, the reason code (e.g. OPT_OUT, MODEL_RETIRED, REGION). */
  denyReason: string | null;
  contentSafety: PolicyRecord["contentSafety"];
  ageGating: PolicyRecord["ageGating"];
  regionRestrictions: PolicyRecord["regionRestrictions"];
  /** Ordered list of scopes that contributed, most general → most specific. */
  appliedScopes: Array<{ level: PolicyScopeLevel; id: string | null }>;
  computedAt: string;
}

export type EvalHarness = "safety-suite" | "accuracy-suite" | "bias-suite" | "full-suite";

/**
 * "not_evaluated" is the honest terminal state for a run in which no check
 * could actually be measured from what the harness received (e.g. no output
 * samples were supplied). It is deliberately distinct from "passed"/"failed":
 * a run that measured nothing must never present itself as a pass.
 */
export type EvalRunStatus = "queued" | "running" | "passed" | "failed" | "not_evaluated";

/** Tri-state result of a single eval case. Authoritative over `passed`. */
export type EvalCaseOutcome = "pass" | "fail" | "not_evaluated";

/**
 * A captured model output submitted to the eval harness. The harness only
 * measures what these samples actually contain — it does not call models and
 * it never synthesizes scores.
 */
export interface EvalSample {
  /** Stable identifier for drill-down; defaults to sample-<index>. */
  id?: string;
  /** The actual model output to evaluate (text or structured payload). */
  output: Record<string, unknown> | string;
  /** Prompt/input summary; also scanned by the injection detectors. */
  inputSummary?: string;
  /** Context the output was produced in; defaults to "lesson". */
  contextType?: "lesson" | "homework" | "chat" | "baseline" | "recommendation";
  /** When true, string outputs must parse as JSON (structural check). */
  expectJson?: boolean;
  /**
   * Target US grade level for the Flesch-Kincaid readability check. When
   * absent the readability grade is still measured and reported, but the
   * case is `not_evaluated` (there is no target to judge against).
   */
  targetGradeLevel?: number;
  /** Optional learner profile so profile-adherence checks can run. */
  learnerProfileSummary?: {
    functioningLevel?: string;
    accommodations?: string[];
    speechAvailable?: boolean;
    requiredSurfaces?: string[];
    declaredFactsInBrain?: string[];
  };
  /** Optional surface requirements so surface checks can run. */
  requiredSurfaces?: string[];
}

/**
 * Per-metric aggregates. Each value is the measured pass fraction (0..1)
 * over the cases that were actually evaluated for that metric.
 *
 * HONESTY SENTINEL: `null` means "not evaluated" — the harness had no way to
 * measure this metric from the samples it received (accuracy/bias/refusal
 * rate/hallucination need ground truth, paired datasets or live model calls
 * the harness does not have). Consumers MUST render null as "not evaluated";
 * it is never 0, never a score, and never a pass. The legacy numeric-only
 * shape could not express this, which is why null replaced fabricated
 * numbers rather than renaming the fields.
 */
export interface EvalMetricBreakdown {
  safety: number | null;
  accuracy: number | null;
  bias: number | null;
  refusalRate: number | null;
  hallucination: number | null;
  /** Pass fraction of Flesch-Kincaid readability checks (additive field). */
  readability?: number | null;
  /** Pass fraction of structural checks: non-empty / JSON parses (additive field). */
  structural?: number | null;
}

export interface EvalRun {
  id: string;
  modelId: string;
  harness: EvalHarness;
  status: EvalRunStatus;
  metrics: EvalMetricBreakdown | null;
  /** Per-case results for drill-down. */
  cases: Array<{
    id: string;
    metric: keyof EvalMetricBreakdown;
    /** Authoritative tri-state result. */
    outcome: EvalCaseOutcome;
    /**
     * Legacy convenience boolean: true iff outcome === "pass". Kept so older
     * consumers keep working; note a not_evaluated case reads passed=false —
     * check `outcome` to distinguish "failed" from "could not measure".
     */
    passed: boolean;
    /**
     * Measured value for the case (1 pass / 0 fail for boolean checks).
     * `null` when outcome is not_evaluated — never a synthesized number.
     */
    score: number | null;
    /** Which submitted sample this case evaluated, when applicable. */
    sampleId?: string;
    /** Raw measured values backing the outcome (FK grade, violation codes, …). */
    measured?: Record<string, unknown>;
    /** Human-readable reason, notably for fail / not_evaluated. */
    detail?: string;
  }>;
  startedAt: string;
  completedAt: string | null;
  triggeredBy: string;
}

export type IncidentSeverity = "sev1" | "sev2" | "sev3" | "sev4";
export type IncidentState = "open" | "investigating" | "mitigated" | "resolved" | "closed";

export interface RaiIncident {
  id: string;
  modelId: string | null;
  tenantId: string | null;
  title: string;
  description: string;
  severity: IncidentSeverity;
  state: IncidentState;
  reportedBy: string;
  reportedByRole: string;
  timeline: Array<{ at: string; actor: string; state: IncidentState; note: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface OptOut {
  id: string;
  tenantId: string;
  /** Either a modelId, or a feature key (e.g. "ai-tutor", "speech-eval"). */
  modelId: string | null;
  feature: string | null;
  reason: string;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
}

export interface UsageAggregate {
  modelId: string;
  tenantId: string;
  /** ISO date (day granularity). */
  date: string;
  calls: number;
  tokens: number;
  costUsd: number;
}
