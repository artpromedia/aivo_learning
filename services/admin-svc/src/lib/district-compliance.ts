/**
 * Tenant-scoped district compliance (WS-F) — the DISTRICT tier of
 * packages/admin-contracts/src/compliance.ts, computed from the tenant's
 * own controls + evidence metadata. NEVER derived from the platform-global
 * SOC 2 register (that table has no tenant column; rendering it as a
 * customer's posture was the original defect the permanent
 * `not_configured` placeholder guarded against).
 *
 * Semantics:
 *   - a tenant with NO control rows is in the intentional SETUP state:
 *     `not_configured`, score null, the 16-control model listed so the
 *     console can start setup. Setup is never presented as an outage.
 *   - once any control exists, the section is a real read: score from
 *     {@link computeScore} over effective statuses ({@link effectiveStatus}
 *     demotes evidence-less "met" to "partial"), null when nothing is
 *     measurable — null is NOT zero.
 *   - evidence expiry is computed at read time (an accepted artifact past
 *     `expires_at` stops counting); nothing mutates on the read path.
 *   - the dashboard payload carries method + statuses + missing-evidence
 *     NAMES only. Artifact keys, notes, and reviewer identities stay in
 *     the drawer API behind its own authorization.
 */
import { sql } from "drizzle-orm";
import {
  DISTRICT_CONTROLS,
  computeScore,
  effectiveStatus,
  type ComplianceControl,
  type ControlStatus,
} from "@aivo/admin-contracts";

export const DISTRICT_COMPLIANCE_CALC_VERSION = "district-evidence-v1";

export interface DistrictControlRow {
  controlId: string;
  status: ControlStatus;
  weight: number;
  excludedReason: string | null;
  remediationHref: string | null;
  /** Accepted, unexpired evidence rows backing the control. */
  acceptedEvidence: number;
  latestEvidenceAt: string | null;
  nextExpiryAt: string | null;
}

export interface DistrictComplianceRead {
  configured: boolean;
  score: number | null;
  calculationVersion: string;
  controls: DistrictControlRow[];
  includedControls: string[];
  excludedControls: Array<{ id: string; reason: string }>;
  weights: Record<string, number>;
  missingEvidence: string[];
  computedAt: string;
}

const VALID_STATUSES = new Set<ControlStatus>(["met", "partial", "missing", "excluded"]);

/**
 * ONE bounded statement: every control row for the tenant joined with its
 * accepted-evidence aggregate (expiry applied in the FILTER — read-time
 * effective status, no mutation). ≤16 rows out by construction.
 */
export async function readDistrictCompliance(
  db: { execute: (q: any) => Promise<any> },
  tenantId: string,
  now: Date,
): Promise<DistrictComplianceRead> {
  const res: any = await db.execute(sql`
    SELECT
      c.control_id,
      c.status,
      c.weight,
      c.excluded_reason,
      c.remediation_href,
      coalesce(e.accepted, 0)::int      AS accepted_evidence,
      e.latest_evidence_at,
      e.next_expiry_at
    FROM district_compliance_controls c
    LEFT JOIN (
      SELECT control_id,
             count(*) FILTER (
               WHERE status = 'accepted'
                 AND deleted_at IS NULL
                 AND (expires_at IS NULL OR expires_at > ${now.toISOString()}::timestamp)
             ) AS accepted,
             max(evidence_date) FILTER (
               WHERE status = 'accepted' AND deleted_at IS NULL
             ) AS latest_evidence_at,
             min(expires_at) FILTER (
               WHERE status = 'accepted' AND deleted_at IS NULL AND expires_at > ${now.toISOString()}::timestamp
             ) AS next_expiry_at
      FROM district_compliance_evidence
      WHERE tenant_id = ${tenantId}
      GROUP BY control_id
    ) e ON e.control_id = c.control_id
    WHERE c.tenant_id = ${tenantId}
    ORDER BY c.control_id
  `);
  const rows: any[] = res.rows ?? res;

  const controls: DistrictControlRow[] = rows.map((r) => ({
    controlId: String(r.control_id),
    status: VALID_STATUSES.has(r.status) ? (r.status as ControlStatus) : "missing",
    weight: Number(r.weight ?? 1),
    excludedReason: r.excluded_reason ?? null,
    remediationHref: r.remediation_href ?? null,
    acceptedEvidence: Number(r.accepted_evidence ?? 0),
    latestEvidenceAt: r.latest_evidence_at ? new Date(r.latest_evidence_at).toISOString() : null,
    nextExpiryAt: r.next_expiry_at ? new Date(r.next_expiry_at).toISOString() : null,
  }));

  return assembleCompliance(controls, now);
}

/** Pure assembly — unit-testable without a database. */
export function assembleCompliance(
  controls: DistrictControlRow[],
  now: Date,
): DistrictComplianceRead {
  const computedAt = now.toISOString();
  if (controls.length === 0) {
    return {
      configured: false,
      score: null,
      calculationVersion: DISTRICT_COMPLIANCE_CALC_VERSION,
      controls: [],
      includedControls: [],
      excludedControls: [],
      weights: {},
      missingEvidence: [...DISTRICT_CONTROLS],
      computedAt,
    };
  }

  const contractControls: ComplianceControl[] = controls.map((c) => {
    const base: ComplianceControl = {
      id: c.controlId,
      tier: "district",
      labelKey: `admin.compliance.district.${c.controlId}`,
      weight: c.status === "excluded" ? 0 : c.weight,
      status: c.status,
      ...(c.excludedReason ? { excludedReason: c.excludedReason } : {}),
      evidence: [],
      // Evidence-less non-excluded controls name themselves as missing
      // evidence; effectiveStatus() then demotes evidence-less "met".
      missingEvidence: c.status !== "excluded" && c.acceptedEvidence === 0 ? [c.controlId] : [],
      remediationHref: c.remediationHref,
    };
    return { ...base, status: effectiveStatus(base) };
  });

  const included = contractControls.filter((c) => c.status !== "excluded" && c.weight > 0);
  const excluded = controls
    .filter((c) => c.status === "excluded")
    .map((c) => ({ id: c.controlId, reason: c.excludedReason ?? "excluded" }));
  const weights: Record<string, number> = {};
  for (const c of included) weights[c.id] = c.weight;

  // Declared controls that still have no accepted evidence + contract
  // controls the tenant has not declared at all — both are "missing
  // evidence" for the drawer, named by control id only.
  const declared = new Set(controls.map((c) => c.controlId));
  const missingEvidence = [
    ...contractControls.filter((c) => c.missingEvidence.length > 0).map((c) => c.id),
    ...DISTRICT_CONTROLS.filter((id) => !declared.has(id)),
  ];

  return {
    configured: true,
    score: computeScore(contractControls),
    calculationVersion: DISTRICT_COMPLIANCE_CALC_VERSION,
    controls,
    includedControls: included.map((c) => c.id),
    excludedControls: excluded,
    weights,
    missingEvidence,
    computedAt,
  };
}

/** Persist a point-in-time score snapshot (mutations + recalculation API). */
export async function writeComplianceScoreSnapshot(
  db: { execute: (q: any) => Promise<any> },
  tenantId: string,
  read: DistrictComplianceRead,
): Promise<void> {
  await db.execute(sql`
    INSERT INTO district_compliance_score_snapshots
      (tenant_id, score, calculation_version, included_controls, excluded_controls, missing_evidence)
    VALUES (
      ${tenantId},
      ${read.score},
      ${read.calculationVersion},
      ${JSON.stringify(read.includedControls)}::jsonb,
      ${JSON.stringify(read.excludedControls)}::jsonb,
      ${JSON.stringify(read.missingEvidence)}::jsonb
    )
  `);
}
