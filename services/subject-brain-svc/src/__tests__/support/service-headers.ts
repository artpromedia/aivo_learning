/**
 * Shared auth headers for route tests — mirrors
 * services/recommendation-svc/src/__tests__/test-auth-headers.ts exactly
 * (same shared-secret dev fallback, same header names from
 * @aivo/security's service-client.ts). Exercises the REAL
 * `registerEnterpriseAuthHook` + `requireServiceToken` path end to end
 * (auth is NOT skipped in these tests) — this is what actually proves the
 * subject-brain-svc auth-defect fix works, not a bypass around it.
 */
export function serviceHeaders(
  serviceName = "learning-svc",
  tenantId = "tenant-1",
): Record<string, string> {
  return {
    "x-service-token": "aivo-internal-dev-token",
    "x-internal-service": serviceName,
    "x-aivo-audience": "subject-brain-svc",
    "x-tenant-id": tenantId,
  };
}
