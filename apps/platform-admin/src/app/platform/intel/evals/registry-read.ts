import "server-only";
import { svcJsonMeta } from "@/lib/platform-api/server";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

/**
 * Evaluation-only registry read (CC-22) — suite versions, private-holdout
 * coverage, benchmark admission and contamination checks as model-serving-svc
 * exposes them from the 0253 tables. An OUTCOME-PRESERVING read: a route the
 * service does not serve yet is `unavailable` + a named reason code, never an
 * invented empty registry. NO fixtures in this module.
 */

export const EVALUATION_REGISTRY_PATH = "/model-program/evaluation-registry";
export const EVALUATION_REGISTRY_NOT_SERVED = "EVALUATION_REGISTRY_ENDPOINT_NOT_SERVED";

export interface EvalRegistrySuiteRow {
  suiteId: string;
  version: string;
  itemBankKind: string;
  status: string;
  signed: boolean;
  /** sha256:… of the frozen probes + thresholds. */
  suiteDigest: string | null;
  registeredAt: string | null;
}

export interface EvalRegistryHoldoutRow {
  holdoutSetId: string;
  version: string;
  coverageStatus: string;
  releasedItems: number | null;
  fingerprintIndexDigest: string | null;
}

export interface EvalRegistryBenchmarkRow {
  benchmarkId: string;
  admissionState: string;
  licenceIdentifier: string | null;
  recommendedDecision: string | null;
}

export interface EvalRegistryCheckRow {
  subjectKind: string;
  outcome: string;
  hitCounts: Record<string, number>;
  checkedAt: string | null;
}

export interface EvalRegistryView {
  suites: EvalRegistrySuiteRow[];
  holdoutSets: EvalRegistryHoldoutRow[];
  benchmarks: EvalRegistryBenchmarkRow[];
  contaminationChecks: EvalRegistryCheckRow[];
}

const rows = (w: unknown, ...keys: string[]): unknown[] => {
  const obj = (w ?? {}) as Record<string, unknown>;
  for (const k of keys) if (Array.isArray(obj[k])) return obj[k] as unknown[];
  return [];
};
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
const counts = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) out[k] = Number(n ?? 0);
  }
  return out;
};

function adapt(body: unknown): EvalRegistryView {
  const b = body as Record<string, unknown>;
  return {
    suites: rows(b, "suites", "evaluationSuites").map((s) => {
      const r = s as Record<string, unknown>;
      return {
        suiteId: str(r.suiteId ?? r.suite_id),
        version: str(r.version),
        itemBankKind: str(r.itemBankKind ?? r.item_bank_kind, "unknown"),
        status: str(r.status, "registered"),
        signed: Boolean(r.signed ?? (r.signature != null)),
        suiteDigest: strOrNull(r.suiteDigest ?? r.suite_digest),
        registeredAt: strOrNull(r.registeredAt ?? r.registered_at),
      };
    }),
    holdoutSets: rows(b, "holdoutSets", "holdout_sets").map((h) => {
      const r = h as Record<string, unknown>;
      return {
        holdoutSetId: str(r.holdoutSetId ?? r.holdout_set_id),
        version: str(r.version),
        coverageStatus: str(r.coverageStatus ?? r.coverage_status, "HOLD"),
        releasedItems: numOrNull(r.releasedItems ?? r.released_items),
        fingerprintIndexDigest: strOrNull(r.fingerprintIndexDigest ?? r.fingerprint_index_digest),
      };
    }),
    benchmarks: rows(b, "benchmarks").map((x) => {
      const r = x as Record<string, unknown>;
      return {
        benchmarkId: str(r.benchmarkId ?? r.benchmark_id),
        admissionState: str(r.admissionState ?? r.admission_state, "candidate"),
        licenceIdentifier: strOrNull(r.licenceIdentifier ?? r.licence_identifier),
        recommendedDecision: strOrNull(r.recommendedDecision ?? r.recommended_decision),
      };
    }),
    contaminationChecks: rows(b, "contaminationChecks", "contamination_checks").map((c) => {
      const r = c as Record<string, unknown>;
      return {
        subjectKind: str(r.subjectKind ?? r.subject_kind, "unknown"),
        outcome: str(r.outcome, "blocked"),
        hitCounts: counts(r.hitCounts ?? r.hit_counts),
        checkedAt: strOrNull(r.checkedAt ?? r.checked_at),
      };
    }),
  };
}

export async function getEvaluationRegistry(): Promise<OverviewSourceResult<EvalRegistryView>> {
  const readAt = new Date().toISOString();
  const base = { source: "model-serving-svc · evaluation registry (0253)", readAt };
  const meta = await svcJsonMeta("model-serving", EVALUATION_REGISTRY_PATH);
  if (!meta.ok) {
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    if (meta.reason === "http_404") {
      // The registry tables exist (0253); the read route is not served yet.
      return { ...base, state: "unavailable", data: null, reasonCode: EVALUATION_REGISTRY_NOT_SERVED, retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = adapt(meta.body);
    const empty =
      data.suites.length === 0 &&
      data.holdoutSets.length === 0 &&
      data.benchmarks.length === 0 &&
      data.contaminationChecks.length === 0;
    return { ...base, state: empty ? "empty" : "ok", data };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}
