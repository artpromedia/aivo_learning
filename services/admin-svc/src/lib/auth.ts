/**
 * Platform capability guard (admin-estate Prompt 2).
 * ------------------------------------------------------------------
 * ONE authorization gate for admin-svc's platform control-plane routes,
 * consuming the canonical capability policy in @aivo/security
 * (platform-capabilities.ts). This replaces the nine copies of
 * `requirePlatformAdmin` (one shared + eight route-local) that authorized
 * by the LITERAL role string — a check the specialized operator roles
 * (Security & Trust, Finance, DevOps, Marketing, Support…) could never
 * pass even for capabilities the access matrix grants them, and that told
 * a narrowed or revoked PLATFORM_ADMIN session nothing had changed.
 *
 * Decisions are fail-closed (unknown role/capability, impersonation
 * tokens, empty permission bags all deny) and every denial of a
 * privileged action emits ONE structured `platform_authz_denied` event
 * (log + counter) with the machine reason — never the token.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  decidePlatformCapability,
  platformDenialEvent,
  verifyJWT,
  type PlatformActorClaims,
  type PlatformCapability,
} from "@aivo/security";
import { createCounter, createLogger } from "@aivo/observability";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

const logger = createLogger("admin-svc.platform-authz");
const denials = createCounter("platform_authz_denials_total", ["capability", "reason", "role"]);

export interface PlatformActor extends PlatformActorClaims {
  sub: string;
  role: string;
  email?: string;
}

/**
 * Verify the bearer token and decide `capability` under the canonical
 * policy. Returns the verified claims on allow; sends the structured 401/
 * 403 and returns null on deny. The capability (not a role name) is the
 * contract in the error body, so a specialized operator's tooling can say
 * exactly which authority was missing.
 */
export async function requireCapability(
  req: FastifyRequest,
  reply: FastifyReply,
  capability: PlatformCapability,
): Promise<PlatformActor | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  let payload: PlatformActor;
  try {
    payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as PlatformActor;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
  const decision = decidePlatformCapability(payload, capability);
  if (!decision.allowed) {
    denials.increment(1, {
      capability,
      reason: decision.reason,
      role: payload.role ?? "unknown",
    });
    logger.warn(
      platformDenialEvent(decision, payload, {
        service: "admin-svc",
        method: req.method,
        path: req.url,
      }) as Record<string, unknown>,
      "platform capability denied",
    );
    reply.code(403).send({
      error: "forbidden",
      code: "capability_required",
      required_capability: capability,
      reason: decision.reason,
    });
    return null;
  }
  (req as FastifyRequest & { user?: PlatformActor }).user = payload;
  return payload;
}

/**
 * Allow when the actor holds ANY of `capabilities` (e.g. a read gated on
 * `curriculum.read` OR `content.manage`). Same fail-closed decision, same
 * structured denial as `requireCapability`; the denial names the FIRST
 * capability (the canonical one for the route) so client tooling has one
 * stable `required_capability` to reason about.
 */
export async function requireAnyCapability(
  req: FastifyRequest,
  reply: FastifyReply,
  capabilities: readonly [PlatformCapability, ...PlatformCapability[]],
): Promise<PlatformActor | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  let payload: PlatformActor;
  try {
    payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as PlatformActor;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
  const decisions = capabilities.map((c) => decidePlatformCapability(payload, c));
  const granted = decisions.find((d) => d.allowed);
  if (granted) {
    (req as FastifyRequest & { user?: PlatformActor }).user = payload;
    return payload;
  }
  const decision = decisions[0] as Extract<ReturnType<typeof decidePlatformCapability>, { allowed: false }>;
  const capability = capabilities[0];
  denials.increment(1, { capability, reason: decision.reason, role: payload.role ?? "unknown" });
  logger.warn(
    platformDenialEvent(decision, payload, {
      service: "admin-svc",
      method: req.method,
      path: req.url,
    }) as Record<string, unknown>,
    "platform capability denied",
  );
  reply.code(403).send({
    error: "forbidden",
    code: "capability_required",
    required_capability: capability,
    reason: decision.reason,
  });
  return null;
}

/** preHandler form for routes that gate declaratively. */
export function capabilityPreHandler(capability: PlatformCapability) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireCapability(req, reply, capability);
  };
}
