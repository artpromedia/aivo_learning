/**
 * Who may call a comms-svc `/api/comms/internal/*` route.
 *
 * Two credentials carry the same shared internal secret:
 *
 *   - the legacy `x-internal-key` header, which most producers still send
 *     (identity-, family-, assessment-, billing-, admin-, status-page-,
 *     learning-svc and ai-svc), and
 *   - the canonical service envelope @aivo/security's `callInternalService`
 *     sends (`x-service-token` + `x-internal-service` + `x-aivo-audience`),
 *     which recommendation-svc uses.
 *
 * The envelope only counts when it is addressed to comms-svc: the audience
 * header must be present and equal "comms-svc". `resolveServiceIdentity`
 * alone tolerates a missing audience, so a token minted for a receiver that
 * does not bind audience would otherwise be accepted here too. A wrong
 * token, a missing service name, or any other audience is rejected.
 */
import {
  matchesInternalServiceToken,
  resolveServiceIdentity,
  SERVICE_AUDIENCE_HEADER,
} from "@aivo/security";

export const COMMS_SERVICE_AUDIENCE = "comms-svc";

export type CommsInternalCaller =
  | { kind: "internal_key" }
  | { kind: "service"; serviceName: string };

function single(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** The verified internal caller, or null when the request must get a 401. */
export function resolveCommsInternalCaller(headers: Record<string, unknown>): CommsInternalCaller | null {
  if (matchesInternalServiceToken(headers["x-internal-key"])) return { kind: "internal_key" };
  if (single(headers[SERVICE_AUDIENCE_HEADER]) !== COMMS_SERVICE_AUDIENCE) return null;
  const resolved = resolveServiceIdentity(headers, { audience: COMMS_SERVICE_AUDIENCE });
  return resolved.kind === "service" ? { kind: "service", serviceName: resolved.identity.serviceName } : null;
}
