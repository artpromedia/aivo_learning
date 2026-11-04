/**
 * Platform capability guard for identity-svc (admin-estate Prompt 2).
 * Same contract as admin-svc's lib/auth.ts: verify the bearer token, decide
 * the named capability under the CANONICAL policy in @aivo/security
 * (platform-capabilities.ts), emit one structured `platform_authz_denied`
 * event (log + counter) on refusal. Replaces the exact-role
 * `payload.role !== "PLATFORM_ADMIN"` guards that locked specialized
 * operator roles out of capabilities the access matrix grants them and
 * ignored narrowed/revoked permission bags.
 */
import {
  decidePlatformCapability,
  platformDenialEvent,
  verifyJWT,
  type PlatformActorClaims,
  type PlatformCapability,
} from "@aivo/security";
import { createCounter, createLogger } from "@aivo/observability";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

const logger = createLogger("identity-svc.platform-authz");
const denials = createCounter("platform_authz_denials_total", ["capability", "reason", "role"]);

export interface PlatformActor extends PlatformActorClaims {
  sub: string;
  role: string;
  email?: string;
}

export async function requirePlatformCapability(
  req: any,
  reply: any,
  capability: PlatformCapability,
): Promise<PlatformActor | null> {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  let payload: PlatformActor;
  try {
    payload = (await verifyJWT(auth.slice(7).trim(), { audience: BEARER_AUDIENCE })) as PlatformActor;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
  const decision = decidePlatformCapability(payload, capability);
  if (!decision.allowed) {
    denials.increment(1, { capability, reason: decision.reason, role: payload.role ?? "unknown" });
    logger.warn(
      platformDenialEvent(decision, payload, {
        service: "identity-svc",
        method: req.method,
        path: req.url,
      }),
      "platform capability denied",
    );
    reply.status(403).send({
      error: "forbidden",
      required_capability: capability,
      reason: decision.reason,
    });
    return null;
  }
  req.user = payload;
  return payload;
}

/** preHandler form for declarative route gating. */
export function platformCapabilityPreHandler(capability: PlatformCapability) {
  return async (req: any, reply: any): Promise<void> => {
    await requirePlatformCapability(req, reply, capability);
  };
}
