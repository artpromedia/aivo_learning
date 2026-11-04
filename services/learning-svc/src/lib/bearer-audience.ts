/**
 * The audience learning-svc requires on user bearer tokens (red team
 * 2026-11-04, SEC-2). learning-svc verifies bearers in `lib/tenant.ts`
 * (`extractAuth`); that helper is to pass `{ audience: BEARER_AUDIENCE }` to
 * `verifyJWT` so a token minted for a different audience is refused here.
 */
import { serviceAudience } from "@aivo/security/audience";

export const BEARER_AUDIENCE = serviceAudience("learning-svc");
