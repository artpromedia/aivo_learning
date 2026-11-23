/**
 * "Download your records" — the ONE real family download that exists on the
 * canonical plane: `GET /api/iep/learners/:learnerId/export/parent-package`
 * (services/iep-svc/src/routes/exports.ts), guardian-gated
 * (`requireGuardianOnLearner`) and reached through the same
 * `/api/iep-canonical` BFF proxy as every other canonical call. The server
 * audits the export and answers a JSON records file — there is no
 * accessible-PDF export on this plane (explicitly out of scope in
 * exports.ts), so the UI never promises a PDF.
 */
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

export interface ParentPackageDownloadResult {
  ok: boolean;
  contentHash?: string | null;
  receiptId?: string | null;
  planStatus?: string | null;
  errorCode?: string | null;
}

export async function downloadParentPackage(learnerId: string): Promise<ParentPackageDownloadResult> {
  try {
    const res = await fetch(
      apiUrl(`/api/iep-canonical/learners/${encodeURIComponent(learnerId)}/export/parent-package`),
      { headers: { accept: "application/json", ...authHeaders() } },
    );
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as
        | { code?: unknown; error?: { code?: unknown } | unknown }
        | null;
      const errObj =
        errBody?.error && typeof errBody.error === "object"
          ? (errBody.error as { code?: unknown })
          : null;
      const errorCode =
        (typeof errObj?.code === "string" && errObj.code) ||
        (typeof errBody?.code === "string" && errBody.code) ||
        `SVC_${res.status}`;
      return { ok: false, contentHash: null, receiptId: null, planStatus: null, errorCode };
    }

    const headerHash = res.headers?.get?.("x-iep-content-hash") ?? null;
    const headerReceiptId = res.headers?.get?.("x-export-receipt-id") ?? null;

    const rawText = typeof res.text === "function" ? await res.text() : "";
    let parsed: Record<string, unknown> | null = null;
    if (rawText) {
      try {
        const candidate = JSON.parse(rawText) as unknown;
        if (candidate && typeof candidate === "object") {
          parsed = candidate as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }
    }

    const activeVersion =
      parsed?.activeVersion && typeof parsed.activeVersion === "object"
        ? (parsed.activeVersion as Record<string, unknown>)
        : null;
    const version =
      parsed?.version && typeof parsed.version === "object"
        ? (parsed.version as Record<string, unknown>)
        : null;
    const receipt =
      parsed?.receipt && typeof parsed.receipt === "object"
        ? (parsed.receipt as Record<string, unknown>)
        : null;

    const bodyHash =
      (typeof activeVersion?.contentHash === "string" && activeVersion.contentHash) ||
      (typeof version?.contentHash === "string" && version.contentHash) ||
      (typeof parsed?.contentHash === "string" && parsed.contentHash) ||
      null;
    const bodyReceiptId =
      (typeof parsed?.receiptId === "string" && parsed.receiptId) ||
      (typeof receipt?.id === "string" && receipt.id) ||
      null;
    const planStatus = typeof parsed?.planStatus === "string" ? parsed.planStatus : null;

    const blob = rawText
      ? new Blob([rawText], { type: res.headers?.get?.("content-type") || "application/json" })
      : await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `iep-records-${learnerId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    return {
      ok: true,
      contentHash: headerHash || bodyHash,
      receiptId: headerReceiptId || bodyReceiptId,
      planStatus,
      errorCode: null,
    };
  } catch {
    return {
      ok: false,
      contentHash: null,
      receiptId: null,
      planStatus: null,
      errorCode: "SERVICE_UNREACHABLE",
    };
  }
}
