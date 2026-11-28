/**
 * Erasure fulfillment for an approved DSAR: the single code path that runs the
 * owner fan-out, purges the subject's export artifacts, issues the (signed)
 * erasure receipt and marks the DSAR fulfilled.
 *
 * Callers own authorization. The operator route (`POST /dsar/:id/fulfill`)
 * calls it only after a DSAR processor passed scope checks and a fresh,
 * verified `data:erase` step-up. The staging synthetic operator
 * (`staging-synthetic-dsar.ts`) calls it only for allow-listed synthetic
 * tenants outside production. Nothing here relaxes a check: a partial fan-out,
 * a legal hold or an unverifiable artifact purge still refuses the receipt.
 */
import { signReceipt, signingKeyringFromEnv } from "@aivo/security";
import { GOVERNANCE_RECEIPT_VERSION } from "@aivo/enterprise-core";
import { emitAuditEvent } from "@aivo/audit-svc";
import type { Actor } from "../routes/context.js";
import { fulfillDsar, recordServiceResponse, startFulfillment, type DsarRequest } from "./dsar-store.js";
import { FamilyErasureHeld } from "./family-erasure.js";
import type { runErasureFanout } from "../orchestrator/erasure.js";
import { purgeSubjectExportArtifacts } from "../lib/export-artifact-purge.js";
import { dataGovernanceRouteLog } from "../lib/route-log.js";

export type EraseFn = (req: Parameters<typeof runErasureFanout>[0]) => ReturnType<typeof runErasureFanout>;

export type ErasureFulfillment =
  | { ok: true; request: DsarRequest | undefined; erasure: Awaited<ReturnType<EraseFn>> }
  | { ok: false; status: 409 | 502; body: Record<string, unknown> };

export async function fulfillErasureDsar(record: DsarRequest, actor: Actor, erase: EraseFn): Promise<ErasureFulfillment> {
  await startFulfillment(record.id, actor);

  let outcome: Awaited<ReturnType<EraseFn>>;
  try {
    outcome = await erase({
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      tenantId: record.tenantId,
      dsarId: record.id,
    });
  } catch (error) {
    if (error instanceof FamilyErasureHeld) return { ok: false, status: 409, body: { error: error.message } };
    throw error;
  }
  await recordServiceResponse(record.id, {
    kind: "erasure",
    checksum: outcome.checksum,
    totalErased: outcome.totalErased,
    totalAnonymized: outcome.totalAnonymized,
    failedServices: outcome.failedServices,
  });
  if (!outcome.allConfirmed) {
    // GL-F02: an owner that failed AND an owner that was never reached
    // both block the receipt. Never let `failedServices: []` with an
    // empty fan-out read as a completed erasure.
    return {
      ok: false,
      status: 502,
      body: {
        error: "partial erasure fan-out — not all required data owners confirmed",
        failedServices: outcome.failedServices,
        missingServices: outcome.missingServices,
        retryableServices: outcome.retryableServices,
        requiredServices: outcome.requiredServices,
        checksum: outcome.checksum,
      },
    };
  }
  // Erasure linkage (PR3-P1-08): no export bundle may outlive the
  // subject's erasure — purge stored artifacts and mark the rows.
  // R14: the purge is the SHARED coordinator both finalization entry
  // points (this one and the legacy deletion finalizer) call.
  const purge = await purgeSubjectExportArtifacts(record.subjectId);
  const failedArtifactDeletes = purge.failedArtifactIds;
  const exportArtifactsErased = purge.erasedCount;
  if (failedArtifactDeletes.length > 0) {
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: "dsar_export_erasure_failed",
      resourceType: "dsar_request",
      resourceId: record.id,
      metadata: {
        checksum: outcome.checksum,
        failedArtifactIds: failedArtifactDeletes,
        erasedArtifactCount: exportArtifactsErased,
      },
    });
    return {
      ok: false,
      status: 502,
      body: {
        error: "export artifact deletion could not be verified",
        failedArtifactIds: failedArtifactDeletes,
        checksum: outcome.checksum,
      },
    };
  }
  // GL-A3-4: the erasure receipt is SIGNED when the signing keyring is
  // configured — algorithm, key version, signer and signing time are all
  // covered by the MAC, so the receipt cannot be fabricated or
  // re-attributed with table access alone. Absent keyring: the receipt
  // is still issued (DSAR fulfilment is legally time-bound) but says so
  // honestly and logs loudly.
  const receiptPayload = {
    kind: "erasure_receipt",
    receiptVersion: GOVERNANCE_RECEIPT_VERSION,
    checksum: outcome.checksum,
    totalErased: outcome.totalErased,
    totalAnonymized: outcome.totalAnonymized,
    services: outcome.results.map((r) => r.service),
    // The manifest this erasure was measured COMPLETE against — an
    // auditor can re-derive the verdict from the receipt alone.
    requiredServices: outcome.requiredServices,
    exportArtifactsErased,
  };
  const signingKeyring = signingKeyringFromEnv();
  const signature = signingKeyring ? signReceipt(receiptPayload, signingKeyring, "data-governance-svc") : null;
  if (!signature) {
    dataGovernanceRouteLog.logger.warn(
      { dsarId: record.id },
      "erasure receipt issued UNSIGNED — AIVO_RECEIPT_SIGNING_KEY_V1 not configured",
    );
  }
  const updated = await fulfillDsar(record.id, { ...receiptPayload, signature }, actor);
  void emitAuditEvent({
    actorId: actor.actorId ?? undefined,
    actorRole: actor.actorRole ?? "system",
    action: "dsar_fulfilled",
    resourceType: "dsar_request",
    resourceId: record.id,
    metadata: { type: "erasure", checksum: outcome.checksum },
  });
  return { ok: true, request: updated, erasure: outcome };
}
