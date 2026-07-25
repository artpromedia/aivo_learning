/**
 * Three-tier compliance models (admin design docs 05 §Compliance, 06 §G, 07).
 *
 * Three scores exist and they never mix:
 *
 *   platform  — SOC 2 controls, vendor risk, vulnerabilities. Internal only.
 *               NEVER rendered to a customer; the customer console shows
 *               "Platform compliance is managed by AIVO" with a trust-center
 *               link instead.
 *   district  — weighted TENANT-scoped controls with evidence (DPA, FERPA,
 *               SSO enforcement, MFA adoption, retention, …).
 *   school    — school-scoped operational controls (IEP timeliness, consent
 *               coverage, roster hygiene). Never aggregates other schools;
 *               district roll-up happens only in the district console.
 *
 * Every score renders with a MethodologyDrawer: which controls are included at
 * what weight, which are excluded and why, the evidence rows behind each, and
 * when + with which calculation version the number was produced. A score whose
 * method is invisible is a vibe, not a compliance posture.
 */

export type ComplianceTier = "platform" | "district" | "school";

export type ControlStatus = "met" | "partial" | "missing" | "excluded";

export interface EvidenceRow {
  artifact: string;
  date: string;
  owner: string;
}

export interface ComplianceControl {
  id: string;
  tier: ComplianceTier;
  labelKey: string;
  /** Relative weight in the tier score. Excluded controls carry 0. */
  weight: number;
  status: ControlStatus;
  /** Why an excluded control is excluded — rendered in the drawer, never hidden. */
  excludedReason?: string;
  evidence: readonly EvidenceRow[];
  /** Evidence the control still needs — drives the "missing evidence" list. */
  missingEvidence: readonly string[];
  /** Deep link to the console where this control is remediated. */
  remediationHref: string | null;
}

export interface ComplianceScore {
  tier: ComplianceTier;
  /** 0–100, or null when not calculable (missing evidence ≠ zero). */
  value: number | null;
  calculatedAt: string;
  calculationVersion: string;
  controls: readonly ComplianceControl[];
}

/** District-tier control ids (doc 06 §G). */
export const DISTRICT_CONTROLS = [
  "dpa-status",
  "ferpa-agreement",
  "coppa-consent",
  "staff-access-reviews",
  "sso-enforcement",
  "mfa-adoption",
  "dormant-accounts",
  "data-residency",
  "export-hygiene",
  "iep-timeliness",
  "required-notices",
  "staff-training",
  "policy-exceptions",
  "retention-configured",
  "roster-accuracy",
  "consent-coverage",
] as const;

/** School-tier control ids (doc 07 §G). */
export const SCHOOL_CONTROLS = [
  "iep-reviews-on-time",
  "required-meetings-held",
  "parent-participation",
  "consent-acknowledgements",
  "caseload-exceptions",
  "intervention-timeliness",
  "staff-access-hygiene",
  "unassigned-learners",
  "roster-errors",
] as const;

export type DistrictControlId = (typeof DISTRICT_CONTROLS)[number];
export type SchoolControlId = (typeof SCHOOL_CONTROLS)[number];

/**
 * Score computation, shared so the drawer's "how this is calculated" text and
 * the number can never disagree. Weighted mean over included controls: met = 1,
 * partial = 0.5, missing = 0. Null (not zero) when nothing is measurable — no
 * evidence must never look like perfect failure or silent success.
 */
export function computeScore(controls: readonly ComplianceControl[]): number | null {
  const included = controls.filter((c) => c.status !== "excluded" && c.weight > 0);
  const totalWeight = included.reduce((sum, c) => sum + c.weight, 0);
  if (totalWeight === 0) return null;
  const points = included.reduce(
    (sum, c) => sum + c.weight * (c.status === "met" ? 1 : c.status === "partial" ? 0.5 : 0),
    0,
  );
  return Math.round((points / totalWeight) * 100);
}

/**
 * A control with failed or missing evidence can be at best `partial` — never
 * silently green (doc 06 §G). Callers run their raw status through this.
 */
export function effectiveStatus(control: ComplianceControl): ControlStatus {
  if (control.status === "excluded") return "excluded";
  if (control.missingEvidence.length > 0 && control.status === "met") return "partial";
  return control.status;
}

/**
 * Guard for the customer surface: the tiers a customer console may fetch or
 * render. The acceptance test asserts customer code never touches "platform".
 */
export const CUSTOMER_VISIBLE_TIERS: readonly ComplianceTier[] = ["district", "school"] as const;

export function isCustomerVisibleTier(tier: ComplianceTier): boolean {
  return CUSTOMER_VISIBLE_TIERS.includes(tier);
}
