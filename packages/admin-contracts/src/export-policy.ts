/**
 * Sensitive-export policy matrix (admin design docs 03 + 10).
 *
 * Every export in either admin app is an ASYNCHRONOUS, policy-checked, audited
 * job. There is no synchronous "download CSV" anywhere: the wizard collects
 * dataset → scope → fields → filters → estimate → reason → reference →
 * handling ack → fresh step-up → submit, the job generates server-side, and
 * the download is a short-lived signed link whose every click is itself
 * audited.
 *
 * This module is the matrix the wizard, the services and the tests share. The
 * SERVER enforces it (data-governance-svc re-derives the policy per request);
 * the client uses the same table to explain — a greyed field says which policy
 * removed it, and a blocked submit names the rule that blocked it.
 */

export type ExportDatasetId =
  | "platform.tenants"
  | "platform.operators"
  | "platform.learners"
  | "platform.financial"
  | "platform.audit"
  | "platform.compliance"
  | "org.learners"
  | "org.staff"
  | "org.audit"
  | "org.compliance"
  | "school.reports"
  | "sped.caseload";

/** Who may request the dataset. Role vocabulary is per-surface. */
export interface ExportPolicy {
  dataset: ExportDatasetId;
  surface: "platform" | "customer";
  /** Platform roles (lowercase families) or customer roles that may request it. */
  roles: readonly string[];
  /**
   * Fields the policy strips, each with the policy NAME the wizard shows —
   * "SSN-class: removed by platform policy" beats a silent absence.
   */
  removedFields: readonly { field: string; policy: string }[];
  /** Reason text is required on every export; some also need a reference. */
  requiresReference: "none" | "ticket" | "legal" | "case";
  /** Every sensitive dataset requires a fresh `data:export` step-up. */
  requiresStepUp: boolean;
  /** Row estimate above which the job is held in `job.awaitingReview`. */
  reviewThreshold: number | null;
  /** Extra handling notice the requester must acknowledge. */
  retentionNotice: boolean;
}

export const EXPORT_POLICIES: readonly ExportPolicy[] = [
  {
    dataset: "platform.tenants",
    surface: "platform",
    roles: ["super"],
    removedFields: [
      { field: "apiSecrets", policy: "secret-material never exports" },
      { field: "ssoTokens", policy: "secret-material never exports" },
    ],
    requiresReference: "none",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "platform.operators",
    surface: "platform",
    roles: ["super"],
    removedFields: [
      { field: "mfaSecrets", policy: "secret-material never exports" },
      { field: "passkeyCredentials", policy: "secret-material never exports" },
    ],
    requiresReference: "ticket",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "platform.learners",
    surface: "platform",
    roles: ["super", "security"],
    removedFields: [
      { field: "healthNotes", policy: "PII minimised without a legal reference" },
      { field: "contactDetails", policy: "PII minimised without a legal reference" },
    ],
    requiresReference: "legal",
    requiresStepUp: true,
    reviewThreshold: 10_000,
    retentionNotice: true,
  },
  {
    dataset: "platform.financial",
    surface: "platform",
    roles: ["super", "finance"],
    removedFields: [{ field: "paymentInstruments", policy: "PCI scope exclusion" }],
    requiresReference: "none",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "platform.audit",
    surface: "platform",
    roles: ["super", "security"],
    removedFields: [],
    requiresReference: "ticket",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "platform.compliance",
    surface: "platform",
    roles: ["super", "security"],
    removedFields: [{ field: "evidenceAttachments", policy: "evidence class restriction" }],
    requiresReference: "none",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "org.learners",
    surface: "customer",
    roles: ["district_admin"],
    removedFields: [
      { field: "ssnClass", policy: "SSN-class fields never present in exports" },
      { field: "healthFields", policy: "restricted by your data-processing agreement" },
    ],
    requiresReference: "none",
    requiresStepUp: true,
    reviewThreshold: 50_000,
    retentionNotice: true,
  },
  {
    dataset: "org.staff",
    surface: "customer",
    roles: ["district_admin"],
    removedFields: [{ field: "authSecrets", policy: "secret-material never exports" }],
    requiresReference: "none",
    requiresStepUp: false,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "org.audit",
    surface: "customer",
    roles: ["district_admin"],
    removedFields: [],
    requiresReference: "ticket",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "org.compliance",
    surface: "customer",
    roles: ["district_admin"],
    removedFields: [{ field: "evidenceAttachments", policy: "evidence class restriction" }],
    requiresReference: "none",
    requiresStepUp: false,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "school.reports",
    surface: "customer",
    roles: ["school_admin", "sped_lead"],
    removedFields: [{ field: "otherSchoolRows", policy: "school scope — other schools' rows excluded" }],
    requiresReference: "none",
    requiresStepUp: false,
    reviewThreshold: null,
    retentionNotice: false,
  },
  {
    dataset: "sped.caseload",
    surface: "customer",
    roles: ["sped_lead", "district_admin"],
    removedFields: [
      { field: "nonCaseloadLearners", policy: "caseload scope — learners outside your caseload excluded" },
    ],
    requiresReference: "none",
    requiresStepUp: true,
    reviewThreshold: null,
    retentionNotice: true,
  },
] as const;

export function exportPolicyFor(dataset: ExportDatasetId): ExportPolicy {
  const policy = EXPORT_POLICIES.find((p) => p.dataset === dataset);
  if (!policy) throw new Error(`No export policy for dataset ${dataset}`);
  return policy;
}

/** May this role request this dataset at all? (The server re-checks.) */
export function mayExport(dataset: ExportDatasetId, role: string): boolean {
  return exportPolicyFor(dataset).roles.includes(role);
}

/** Export job lifecycle (doc 12 §jobs). */
export type ExportJobStatus =
  | "queued"
  | "generating"
  | "ready"
  | "failed"
  | "expired"
  | "cancelled"
  | "awaiting-review";

export interface ExportJob {
  id: string;
  dataset: ExportDatasetId;
  status: ExportJobStatus;
  requestedBy: string;
  requestedAt: string;
  /** Scope summary the job card displays (org / school / filter digest). */
  scopeSummary: string;
  reason: string;
  reference: string | null;
  /** Populated when ready. */
  rowCount: number | null;
  sizeBytes: number | null;
  checksum: string | null;
  expiresAt: string | null;
  /** Error class when failed — the card offers retry on transient classes. */
  errorClass: string | null;
  /** Audit reference for the export request itself. */
  auditRef: string | null;
  /** Every download of the artifact, appended by the server. */
  downloads: readonly { at: string; by: string }[];
}

/** Signed download links are short-lived; the constant is shared with the UI copy. */
export const DOWNLOAD_LINK_TTL_MINUTES = 15;
