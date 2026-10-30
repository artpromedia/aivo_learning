export type ReportedResult = "pass" | "warn" | "fail" | "unknown";
export type EvidenceLevel = "verified" | "observed" | "configured" | "stale" | "unknown";
export const COMPLIANCE_SOURCE = "admin-svc · /compliance/controls";
export const VERIFICATION_DEPENDENCY = "B08: verification receipt bound to service/image/candidate + time";
export const GUARD_DEPENDENCY = "B06/B07 backend guard parity";

export interface WireComplianceControl {
  id: string;
  label: string;
  category?: string;
  status: string;
  evidence?: string;
  runbook?: string;
  lastCheckedAt?: string;
}

export interface ComplianceEvidence {
  reported: ReportedResult;
  evidenceLevel: EvidenceLevel;
  basis: string;
  source: typeof COMPLIANCE_SOURCE;
  checkedAt: string | null;
  candidate: null;
  dependency: string;
}

const BASES: Record<string, { level: "observed" | "configured"; basis: string }> = {
  "https-ingress": { level: "configured", basis: "Environment label NODE_ENV=production — not a TLS observation." },
  "rate-limit": { level: "configured", basis: "Hardcoded assertion about identity-svc bootstrap — not a rate-limit exercise." },
  "step-up-enforcement": { level: "configured", basis: "STEP_UP_AUTH feature flag and declared route list — not an enforcement test." },
  "audit-immutable": { level: "configured", basis: "AUDIT_IMMUTABLE feature flag — not an append-only or hash-chain test." },
  "aes-at-rest": { level: "configured", basis: "MFA_ENCRYPTION_KEY presence — not an observation of encrypted storage." },
  "gitleaks-ci": { level: "configured", basis: "Environment-reported CI status — no scan receipt or candidate binding." },
  "tenant-isolation": { level: "observed", basis: "Recorded denial count in the last 24 hours; zero denials does not verify tenant isolation." },
  "mfa-adoption": { level: "observed", basis: "Database MFA counts for a limited role set: excludes ENGINEERING and SECURITY, includes customer role DISTRICT_ADMIN; not full internal adoption." },
  "jwt-rs256": { level: "observed", basis: "Public key loaded in-process — not an end-to-end signing or verification test." },
};

export function classifyComplianceControl(control: WireComplianceControl, now = Date.now()): ComplianceEvidence {
  const reported: ReportedResult = ["pass", "warn", "fail", "unknown"].includes(control.status)
    ? control.status as ReportedResult : "unknown";
  const known = BASES[control.id];
  const timestamp = control.lastCheckedAt ? Date.parse(control.lastCheckedAt) : NaN;
  const checkedAt = Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
  let evidenceLevel: EvidenceLevel = known?.level ?? "unknown";
  let basis = known?.basis ?? "No known evidence basis for this control.";
  if (reported === "fail" || reported === "unknown" || /probe error/i.test(control.evidence ?? "")) {
    evidenceLevel = "unknown";
    basis = `Reported ${reported}; probe failed, is unknown, or returned an error. ${basis}`;
  } else if (!checkedAt || timestamp > now) {
    evidenceLevel = "unknown";
    basis = `Missing, invalid, or future checked time. ${basis}`;
  } else if (known && now - timestamp > 24 * 60 * 60 * 1000) {
    evidenceLevel = "stale";
    basis = `Checked more than 24 hours ago. ${basis}`;
  }
  return { reported, evidenceLevel, basis, source: COMPLIANCE_SOURCE, checkedAt, candidate: null, dependency: VERIFICATION_DEPENDENCY };
}

export function summarizeComplianceEvidence(controls: readonly ComplianceEvidence[]): Record<EvidenceLevel, number> {
  const counts = { verified: 0, observed: 0, configured: 0, stale: 0, unknown: 0 };
  for (const control of controls) counts[control.evidenceLevel]++;
  return counts;
}

export const RELEASE_EVIDENCE = [
  { label: "Certification smoke / evaluation per candidate", dependency: "B00/B09", basis: "No candidate-evidence read contract exists for this console." },
  { label: "Reviewed content coverage", dependency: "B02/B09", basis: "No release-qualified reviewed-content coverage read contract exists for this console." },
  { label: "Deployed device / browser evidence", dependency: "B09/D06", basis: "No deployed device/browser test evidence read contract exists for this console." },
  { label: "Required external decisions", dependency: "Product / Finance / Legal", basis: "Privacy policy dispositions, refund policy approval, and media/model rights require external owner decisions; no decision-evidence read contract exists for this console." },
] as const;
