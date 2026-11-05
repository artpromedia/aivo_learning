/**
 * SEC-4 — verification of self-registered district and school tenants
 * (migration 0383, `tenants.verification_status`).
 *
 * Anyone can register as a district admin, school admin or teacher and gets
 * a fresh B2B tenant. Such a tenant starts `pending` and stays unable to act
 * on children until AIVO's platform review approves it:
 *
 *   - no learner may be created, imported or rostered into it (route checks
 *     everywhere a learner is created, and a BEFORE INSERT/UPDATE trigger on
 *     `learners` as the backstop);
 *   - it cannot act as the school consent authority: its recorded
 *     student-data basis (FERPA school official / district-collected parental
 *     consent) does not count, it cannot record one, and its admins cannot
 *     write school-official consent for a learner.
 *
 * Existing tenants and platform-provisioned ones are `verified` (the column
 * default), so nothing that exists today changes behaviour.
 */
import { eq } from "drizzle-orm";
import { tenants } from "./schema/tenants.js";

export const TENANT_VERIFICATION_STATUSES = ["pending", "verified", "rejected"] as const;
export type TenantVerificationStatus = (typeof TENANT_VERIFICATION_STATUSES)[number];

/** The typed refusal every gated path answers with (HTTP 403). */
export const TENANT_VERIFICATION_PENDING_CODE = "tenant_verification_pending" as const;

export const TENANT_VERIFICATION_PENDING_MESSAGE =
  "This organization is waiting for AIVO to verify it. Learners and school consent are available once it is verified.";

/** The `{ error, code }` body a refused request receives. */
export function tenantVerificationRefusal(status: TenantVerificationStatus | null) {
  return { error: TENANT_VERIFICATION_PENDING_MESSAGE, code: TENANT_VERIFICATION_PENDING_CODE, verificationStatus: status };
}

/** The tenant's verification status, or null when the tenant does not exist. */
export async function tenantVerificationStatus(db: any, tenantId: string): Promise<TenantVerificationStatus | null> {
  const [row] = await db
    .select({ status: tenants.verificationStatus })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!row) return null;
  return (TENANT_VERIFICATION_STATUSES as readonly string[]).includes(row.status) ? (row.status as TenantVerificationStatus) : "pending";
}

/** True only for an existing, verified tenant. Anything else (pending, rejected, unknown) is not. */
export async function isTenantVerified(db: any, tenantId: string): Promise<boolean> {
  return (await tenantVerificationStatus(db, tenantId)) === "verified";
}

/** True when `err` is the learners trigger's refusal (a path without its own route check). */
export function isTenantVerificationFenceError(err: unknown): boolean {
  const e = err as { message?: unknown; cause?: { message?: unknown } };
  const text = `${typeof e?.message === "string" ? e.message : ""} ${typeof e?.cause?.message === "string" ? e.cause.message : ""}`;
  return text.includes(TENANT_VERIFICATION_PENDING_CODE);
}
