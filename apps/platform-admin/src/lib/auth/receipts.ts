import "server-only";
import type { OperationReceipt } from "@aivo/admin-contracts/receipt";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { SESSION } from "@/lib/env";

/**
 * Operation-receipt persistence (packet A5, backend requirement).
 * ------------------------------------------------------------------
 * Ships each emitted OperationReceipt to audit-svc's `/receipts` store so the
 * Activity/Audit consoles can retrieve it later by operation id, and so the
 * server-side blocked gate (`GET /receipts/blocked`) can enforce
 * highRiskAllowedAfter across sessions — not just in the tab that saw the
 * failure.
 *
 * Same doctrine as audit.ts: the structured stdout line is written FIRST and
 * unconditionally — it is the durable local record that survives audit-svc
 * being unreachable. Delivery is therefore best-effort: network failures are
 * logged structurally and swallowed, never thrown into the mutation path.
 * audit-svc's upsert is keyed by operationId, so retried emissions update the
 * stored delivery state instead of duplicating.
 */

/**
 * Server-authoritative auth headers for the audit-svc call — the same
 * mint-on-expiry pattern lib/platform-api/server.ts uses for its reads (that
 * module's `authHeaders` is private to it; the building blocks are shared).
 */
async function authHeaders(): Promise<Record<string, string> | null> {
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) return null;
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }
  return {
    accept: "application/json",
    "content-type": "application/json",
    "x-aivo-user": session.userId,
    "x-aivo-active-role": session.role,
    "x-aivo-surface": "platform-admin",
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
  };
}

export async function persistOperationReceipt(receipt: OperationReceipt): Promise<void> {
  // Durable local record first, regardless of network — the pod log pipeline
  // captures this line even when audit-svc never hears about the receipt.
  try {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ kind: "platform.operation_receipt", ...receipt }));
  } catch {
    // Even the local write failed; the receipt's own auditStatus pipeline
    // (emitPlatformAuditAcked) is the surface that reports that condition.
  }

  const url = process.env.AUDIT_SVC_URL;
  if (!url) return;
  try {
    const headers = await authHeaders();
    if (!headers) {
      // No valid platform session to authenticate the write (e.g. background
      // context) — the stdout line above remains the record.
      // eslint-disable-next-line no-console
      console.log(
        JSON.stringify({
          kind: "platform.operation_receipt.delivery_skipped",
          operationId: receipt.operationId,
          reason: "no_session",
        }),
      );
      return;
    }
    const res = await fetch(`${url.replace(/\/$/, "")}/receipts`, {
      method: "POST",
      headers,
      body: JSON.stringify(receipt),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      // eslint-disable-next-line no-console
      console.log(
        JSON.stringify({
          kind: "platform.operation_receipt.delivery_failed",
          operationId: receipt.operationId,
          status: res.status,
        }),
      );
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        kind: "platform.operation_receipt.delivery_failed",
        operationId: receipt.operationId,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
