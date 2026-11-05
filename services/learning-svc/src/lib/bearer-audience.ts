/**
 * The audiences learning-svc accepts on user bearer tokens (red team 2026-11-04,
 * SEC-2): its own `aivo:learning-svc`, the customer plane, and the platform plane
 * when the platform admin console calls it (see BEARER_VERIFYING_SERVICES in
 * @aivo/security/audience). A token whose `aud` names none of them is
 * refused.
 * learning-svc verifies bearers in `lib/tenant.ts` (`extractAuth`); that
 * helper is to pass `{ audience: BEARER_AUDIENCE }` to `verifyJWT`.
 */
import { bearerAudiences } from "@aivo/security/audience";

export const BEARER_AUDIENCE = bearerAudiences("learning-svc");
