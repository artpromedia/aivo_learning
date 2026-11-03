export type ReportedResult = "pass" | "warn" | "fail" | "unknown";
export type EvidenceLevel =
  "verified" | "observed" | "configured" | "stale" | "unknown";
export const COMPLIANCE_SOURCE = "admin-svc · /compliance/controls";
export const VERIFICATION_DEPENDENCY =
  "B08: verification receipt bound to service/image/candidate + time";
export const GUARD_DEPENDENCY = "B06/B07 backend guard parity";

export interface WireComplianceControl {
  id: string;
  label: string;
  category?: string;
  status: string;
  evidenceState?: unknown;
  evidence?: string;
  runbook?: string;
  lastCheckedAt?: string;
}

export interface ComplianceEvidence {
  reported: ReportedResult;
  evidenceLevel: EvidenceLevel;
  basis: string;
  basisValues?: { state: EvidenceLevel };
  source: typeof COMPLIANCE_SOURCE;
  checkedAt: string | null;
  candidate: null;
  dependency: string;
}

export function parseEvidenceState(value: unknown): EvidenceLevel {
  return ["configured", "observed", "verified", "stale", "unknown"].includes(
    value as string,
  )
    ? (value as EvidenceLevel)
    : "unknown";
}

export function classifyComplianceControl(
  control: WireComplianceControl,
  _now = Date.now(),
): ComplianceEvidence {
  const reported: ReportedResult = ["pass", "warn", "fail", "unknown"].includes(
    control.status,
  )
    ? (control.status as ReportedResult)
    : "unknown";
  const timestamp = control.lastCheckedAt
    ? Date.parse(control.lastCheckedAt)
    : NaN;
  const checkedAt = Number.isFinite(timestamp)
    ? new Date(timestamp).toISOString()
    : null;
  const evidenceLevel = parseEvidenceState(control.evidenceState);
  const basis =
    evidenceLevel === "configured"
      ? "platformB.complianceWork.basis.configured"
      : evidenceLevel === "unknown"
        ? "platformB.complianceWork.basis.unknown"
        : "platformB.complianceWork.basis.serverState";
  return {
    reported,
    evidenceLevel,
    basis,
    ...(basis.endsWith("serverState") ? { basisValues: { state: evidenceLevel } } : {}),
    source: COMPLIANCE_SOURCE,
    checkedAt,
    candidate: null,
    dependency: VERIFICATION_DEPENDENCY,
  };
}

export function complianceControlTone(evidence: ComplianceEvidence) {
  return evidence.reported === "fail"
    ? "danger"
    : evidence.reported === "pass" &&
        ["observed", "verified"].includes(evidence.evidenceLevel)
      ? "ok"
      : evidence.evidenceLevel === "unknown"
        ? "neutral"
        : "warn";
}

export function summarizeComplianceEvidence(
  controls: readonly ComplianceEvidence[],
): Record<EvidenceLevel, number> {
  const counts = {
    verified: 0,
    observed: 0,
    configured: 0,
    stale: 0,
    unknown: 0,
  };
  for (const control of controls) counts[control.evidenceLevel]++;
  return counts;
}
