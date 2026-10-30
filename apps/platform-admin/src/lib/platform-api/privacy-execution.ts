import { bffMutate } from "./client";
import { z } from "zod";

const timestamp = z.string().datetime({ offset: true });
const policySchema = z.object({
  id: z.string().min(1),
  version: z.number().int().nonnegative(),
  manifestHash: z.string().min(1),
  status: z.enum(["draft", "approved", "revoked"]),
  proposedBy: z.string().min(1),
  approvedBy: z.string().min(1).nullable(),
  approvedAt: timestamp.nullable(),
  revokedAt: timestamp.nullable(),
  externalOwners: z.array(z.string()),
  classCount: z.number().int().nonnegative(),
});
const policiesSchema = z.object({
  contract: z.literal("privacy-policies/v1"),
  policies: z.array(policySchema),
  asOf: timestamp,
});
const summarySchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  subjectId: z.string().uuid(),
  operation: z.enum(["export", "erase", "retention"]),
  status: z.enum([
    "planned",
    "running",
    "partial",
    "blocked",
    "complete",
    "cancelled",
  ]),
});
const jobsSchema = z.object({
  contract: z.literal("privacy-jobs/v1"),
  jobs: z.array(summarySchema),
  nextCursor: z.string().nullable(),
  asOf: timestamp,
});
export type PrivacyPolicies = z.infer<typeof policiesSchema>;
export type PrivacyJobs = z.infer<typeof jobsSchema>;
export const eligiblePrivacyPolicies = (data: PrivacyPolicies) =>
  data.policies.filter(
    (policy) =>
      policy.status === "approved" &&
      !policy.revokedAt &&
      !!policy.approvedAt &&
      !!policy.approvedBy &&
      policy.approvedBy !== policy.proposedBy,
  );
export const privacyCreationAvailability = (
  read: PrivacyRead<PrivacyPolicies> | null,
) =>
  read?.state === "permission-limited"
    ? "permission"
    : read?.state !== "ok"
      ? "policiesUnavailable"
      : eligiblePrivacyPolicies(read.data).length
        ? "policiesReady"
        : "noPolicies";
export const adaptPrivacyPolicies = (wire: unknown) =>
  policiesSchema.parse(wire);
export const adaptPrivacyJobs = (wire: unknown) => jobsSchema.parse(wire);
const detailSchemas = {
  scopeKind: z.enum(["scoped", "full"]),
  owners: z.array(
    z.object({
      owner: z.string(),
      state: z.enum(["pending", "ok", "failed"]),
      counts: z.record(z.number().nonnegative()),
      error: z.string().nullable(),
      receiptAt: timestamp.nullable(),
    }),
  ),
  legalHolds: z.array(
    z.object({
      id: z.string(),
      matterRef: z.string(),
      scopeType: z.string(),
      placedAt: timestamp,
      expiresAt: timestamp.nullable(),
    }),
  ),
  unclassified: z.array(
    z.object({
      table: z.string(),
      column: z.string().optional(),
      reason: z.string(),
    }),
  ),
  objectStores: z.array(
    z.object({
      store: z.string(),
      state: z.enum(["pending", "purged", "retained", "failed"]),
      receiptAt: timestamp.nullable(),
    }),
  ),
  checkpoints: z.array(
    z.object({
      at: timestamp,
      digest: z.string(),
      classesDone: z.number().int().nonnegative(),
    }),
  ),
  blockReason: z.enum([
    "legal_hold",
    "unclassified",
    "external_owner",
    "other",
  ]),
  allowedActions: z.array(z.enum(["run", "retry", "cancel"])),
};
type PrivacyDetails = {
  [K in keyof typeof detailSchemas]?: z.infer<(typeof detailSchemas)[K]>;
};
function proposedDetails(row: Record<string, unknown>): PrivacyDetails {
  return Object.fromEntries(
    Object.entries(detailSchemas).flatMap(([key, schema]) => {
      const parsed = schema.safeParse(row[key]);
      return parsed.success ? [[key, parsed.data]] : [];
    }),
  ) as PrivacyDetails;
}

export const PRIVACY_COMPLETION_DEPENDENCY =
  "B08/BR12: reviewed ownership/dispositions for every populated class + JSON/object stores";
export const SCOPED_PRIVACY_NOTICE =
  "Scoped to declared classes — fullDsarConfirmed: false; does not fulfill a full DSAR";
export const isPrivacyUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown) =>
  value === undefined || value === null
    ? "Not recorded"
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

export function privacyEvidenceEntries(
  evidence: unknown,
  timeline: unknown,
): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  function visit(value: unknown) {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    const entry = record(value);
    if (
      ["scope", "coverage", "externalOwnersPending", "fullDsarConfirmed"].some(
        (key) => key in entry,
      )
    )
      found.push(entry);
    Object.values(entry).forEach((child) => {
      if (child && typeof child === "object") visit(child);
    });
  }
  visit(evidence);
  visit(timeline);
  return found;
}

export function privacyFulfillmentMessage(
  status: string,
  entries: readonly Record<string, unknown>[],
) {
  if (status !== "fulfilled")
    return "◐ Full request fulfillment is not confirmed.";
  return entries.some((entry) => entry.fullDsarConfirmed === true)
    ? "✓ Full request fulfillment explicitly confirmed by recorded evidence."
    : "⚠ Fulfilled (scoped/unconfirmed) — not full request fulfillment.";
}

export interface PrivacyJob {
  id: string;
  tenantId: string;
  subjectId: string;
  operation: string;
  status: string;
  scope: string;
  coverage: string;
  classesDone: string;
  externalOwnersPending: string;
  owners: Array<{ name: string; ok: boolean; counts: string; error: string }>;
  exportsPurged: string;
  checkpointDigest: string;
  asOf: string;
  updatedAt: string;
  fullDsarConfirmed: boolean;
  legalHold: boolean;
  details: PrivacyDetails;
}
export function adaptPrivacyJob(value: unknown): PrivacyJob {
  const row = record(value);
  if (
    typeof row.id !== "string" ||
    typeof row.tenant_id !== "string" ||
    typeof row.status !== "string" ||
    ![
      "planned",
      "running",
      "partial",
      "blocked",
      "complete",
      "cancelled",
    ].includes(row.status)
  )
    throw new Error("invalid_privacy_job");
  const receipt = record(row.receipt_json);
  const checkpoint = record(row.checkpoint_json);
  const details = proposedDetails(row);
  return {
    id: row.id,
    tenantId: row.tenant_id,
    subjectId: text(row.subject_id),
    operation: text(row.operation),
    status: row.status,
    scope: text(receipt.scope),
    coverage: text(receipt.coverage),
    classesDone: text(receipt.classesDone),
    externalOwnersPending: text(receipt.externalOwnersPending),
    owners: Object.entries(record(checkpoint.__owners)).map(([name, raw]) => {
      const owner = record(raw);
      return {
        name,
        ok: owner.ok === true,
        counts: text(owner.counts),
        error: text(owner.error),
      };
    }),
    exportsPurged: text(checkpoint.__exportsPurged),
    checkpointDigest: text(receipt.checkpointDigest),
    asOf: text(receipt.asOf),
    updatedAt: text(row.updated_at),
    fullDsarConfirmed:
      details.scopeKind === "full" && row.fullDsarConfirmed === true,
    details,
    legalHold:
      (details.legalHolds?.length ?? 0) > 0 ||
      details.blockReason === "legal_hold" ||
      (row.status === "blocked" &&
        (row.reason === "legal_hold" ||
          receipt.reason === "legal_hold" ||
          checkpoint.reason === "legal_hold")),
  };
}

export type PrivacyRead<T> =
  | { state: "ok"; data: T }
  | {
      state: "permission-limited" | "unavailable" | "not-found";
      error: string;
    };
export interface PrivacyCatalog {
  classes: unknown[];
  scope: string;
  fullPhysicalCoverageCertified: false;
}
const base = "governance/api/governance/execution";
export const privacyCreatePath = `${base}/jobs`;
export const privacyCreateReceipt = (wire: unknown): string | null => {
  const parsed = z
    .object({
      id: z.string().uuid(),
      status: z.string(),
      scope: z.string(),
      unclassifiedCount: z.number().int().nonnegative(),
    })
    .safeParse(wire);
  return parsed.success ? parsed.data.id : null;
};
async function readPrivacy<T>(
  path: string,
  adapt: (wire: unknown) => T,
): Promise<PrivacyRead<T>> {
  try {
    const response = await fetch(`/api/bff/${path}`, {
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (!response.ok) {
      const body = record(await response.json().catch(() => ({})));
      return {
        state:
          response.status === 403
            ? "permission-limited"
            : response.status === 404
              ? "not-found"
              : "unavailable",
        error: text(body.error ?? `HTTP_${response.status}`),
      };
    }
    return { state: "ok", data: adapt(await response.json()) };
  } catch {
    return {
      state: "unavailable",
      error: "Network or invalid response — current state unknown",
    };
  }
}
export const readPrivacyJob = (id: string, tenantId: string) =>
  readPrivacy(
    `${base}/jobs/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`,
    (wire) => {
      const job = adaptPrivacyJob(wire);
      if (job.id !== id || job.tenantId !== tenantId)
        throw new Error("privacy_job_scope_mismatch");
      return job;
    },
  );
export const readPrivacyPolicies = () =>
  readPrivacy(`${base}/policies?status=approved`, adaptPrivacyPolicies);
export const readPrivacyJobs = (tenantId: string, status = "", cursor = "") =>
  readPrivacy(
    `${base}/jobs?tenantId=${encodeURIComponent(tenantId)}&status=${encodeURIComponent(status)}&cursor=${encodeURIComponent(cursor)}`,
    (wire) => {
      const page = adaptPrivacyJobs(wire);
      if (page.jobs.some((job) => job.tenantId !== tenantId))
        throw new Error("privacy_jobs_scope_mismatch");
      return page;
    },
  );
export const canRetryPrivacyJob = (job: PrivacyJob) =>
  job.details.allowedActions?.includes("retry") === true ||
  (job.status === "partial" && !job.legalHold);
export const readPrivacyCatalog = () =>
  readPrivacy(`${base}/catalog`, (wire): PrivacyCatalog => {
    const value = record(wire);
    if (!Array.isArray(value.classes) || typeof value.scope !== "string")
      throw new Error("invalid_catalog");
    return {
      classes: value.classes,
      scope: value.scope,
      fullPhysicalCoverageCertified: false,
    };
  });

export async function mutatePrivacyJob(
  action: "run" | "cancel",
  id: string,
  tenantId: string,
  token?: string,
) {
  const result =
    action === "run"
      ? await bffMutate(
          "POST",
          `${base}/jobs/${encodeURIComponent(id)}/run`,
          { tenantId },
          token,
        )
      : await bffMutate(
          "POST",
          `${base}/jobs/${encodeURIComponent(id)}/cancel`,
          { tenantId },
          token,
        );
  const current = await readPrivacyJob(id, tenantId);
  const notice =
    result.status === "error"
      ? result.error === "NETWORK"
        ? "Outcome unknown — re-read shows current state when available."
        : `Action response: ${result.error}. Re-read shows current state when available.`
      : "Action response received. Re-read shows current state when available; no completion is inferred from the action response.";
  return { result, current, notice };
}
