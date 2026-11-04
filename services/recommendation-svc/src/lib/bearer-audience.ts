/**
 * The audience recommendation-svc requires on user bearer tokens (red team 2026-11-04,
 * SEC-2). Every bearer `verifyJWT` call in this service passes it, so a
 * token minted for a different audience is refused here.
 */
import { serviceAudience } from "@aivo/security/audience";

export const BEARER_AUDIENCE = serviceAudience("recommendation-svc");
