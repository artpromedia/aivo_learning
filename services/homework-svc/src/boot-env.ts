import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * DATABASE_URL is intentionally absent: server.ts already refuses to boot
 * without it in production and that guard stays authoritative. OCR engine
 * credentials (Vision/Textract/Tesseract) are opt-in by design — the
 * orchestrator registers whichever engines have credentials.
 */
export const bootEnvContract: BootEnvContract = {
  service: "homework-svc",
  vars: [
    // Audit emission to audit-svc signs with this token; without it every
    // homework audit event is silently dropped in production.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Peer link for the audit emitter — validated when set.
    { name: "AUDIT_SVC_URL", kind: "url", required: false },
  ],
};
