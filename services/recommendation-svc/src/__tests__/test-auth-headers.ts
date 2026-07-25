/**
 * Shared auth headers for route tests (ADR 0011 contract).
 *
 * Candidate generation requires a verified SERVICE identity; decisions
 * derive the actor from the verified request context (dev x-actor headers
 * outside production). Body actorRole is rejected outright.
 */

/** Verified internal-service caller (dev fallback secret, off-prod only). */
export function serviceHeaders(
  serviceName = "learning-svc",
  tenantId = "tenant-1",
): Record<string, string> {
  return {
    "x-service-token": "aivo-internal-dev-token",
    "x-internal-service": serviceName,
    "x-aivo-audience": "recommendation-svc",
    "x-tenant-id": tenantId,
  };
}

/** Verified human actor via the dev header path (off-prod only). */
export function actorHeaders(
  role: string,
  actorId = `user-${role}-1`,
  tenantId = "tenant-1",
): Record<string, string> {
  return {
    "x-actor-id": actorId,
    "x-actor-role": role,
    "x-tenant-id": tenantId,
  };
}
