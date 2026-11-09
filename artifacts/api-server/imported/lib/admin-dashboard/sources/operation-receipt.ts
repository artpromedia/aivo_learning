import "server-only";

/**
 * Operation receipt by id — the read behind the durable receipt route.
 *
 * Release blocker 6 was never that receipts look wrong: OperationReceipt
 * already renders result, auditStatus, the per-item partial table, acting-for
 * and rollback-or-explanation. It was that a receipt existed only in the tab
 * that created it, so it could not be linked in an incident ticket, quoted to
 * a district, or reopened after a navigation.
 *
 * This read gives it an address. It goes through readService for the same
 * reason the learner detail does: server components have no cookie jar and no
 * origin for a relative URL, and the transport classifies failures for us.
 *
 * Contract C-8: GET /admin/receipts/:operationId does not exist yet. Until it
 * does the route renders capability_missing — non-retryable, with a support
 * reference — which is the honest state, and it starts working the day the
 * endpoint ships with no frontend change.
 */
import type { OperationReceipt as Receipt } from "@aivo/admin-contracts/receipt";
import { readService } from "@/lib/admin-dashboard/sources/server";
import type { SessionData } from "@/lib/auth/session";

export type ReceiptRead =
  | { status: "ok"; receipt: Receipt }
  | { status: "notFound" }
  | {
      status: "failed";
      state: "not_configured" | "permission_limited" | "unavailable";
      reasonCode: string;
      retryable: boolean;
      supportReference?: string;
    };

/**
 * Minimal structural check before we hand a body to the receipt renderer.
 * A receipt is legal evidence in an audit conversation — rendering a partially
 * shaped one as if it were complete is worse than refusing it, so a body that
 * does not carry the fields the component depends on resolves to
 * contract_mismatch rather than being patched up with defaults.
 */
function isReceipt(body: unknown): body is Receipt {
  if (typeof body !== "object" || body === null) return false;
  const r = body as Record<string, unknown>;
  return (
    typeof r.operationId === "string" &&
    typeof r.actionLabel === "string" &&
    typeof r.result === "string" &&
    typeof r.auditStatus === "string" &&
    typeof r.resource === "object" &&
    r.resource !== null &&
    typeof r.actor === "object" &&
    r.actor !== null &&
    typeof r.scope === "object" &&
    r.scope !== null &&
    Array.isArray(r.items) &&
    Array.isArray(r.diff) &&
    typeof r.rollback === "object" &&
    r.rollback !== null
  );
}

export async function getOperationReceipt(
  session: SessionData,
  operationId: string,
): Promise<ReceiptRead> {
  const read = await readService<unknown>(
    "admin",
    `/admin/receipts/${encodeURIComponent(operationId)}`,
    session,
  );

  if (read.kind === "failed") {
    // A receipt for another tenant is a 403 from admin-svc. We surface that as
    // notFound: confirming a receipt id exists elsewhere would leak the shape
    // of another customer's operations.
    if (read.state === "permission_limited" && read.status === 403) return { status: "notFound" };
    return {
      status: "failed",
      state: read.state,
      reasonCode: read.reasonCode,
      retryable: read.retryable,
      supportReference: read.supportReference,
    };
  }

  if (!isReceipt(read.body)) {
    return {
      status: "failed",
      state: "unavailable",
      reasonCode: "contract_mismatch",
      retryable: false,
    };
  }

  return { status: "ok", receipt: read.body };
}
