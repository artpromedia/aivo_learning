/**
 * Test-only stand-in for identity-svc `/api/auth/step-up/verify-internal`.
 *
 * Provider registry create/publish delegate step-up verification to
 * identity-svc (single-use jti + sub + sid + stepUpCtx). Unit tests have no
 * identity-svc, so this stub verifies the grant's signature, step-up family
 * and exact scope — enough for accept/reject assertions — and returns
 * identity's `{valid}` shape. The real binding is covered by identity-svc's
 * own suite. The URL is published via IDENTITY_SVC_URL, which the helper
 * reads at call time.
 */
import Fastify, { type FastifyInstance } from "fastify";
import { signJWT, verifyJWT } from "@aivo/security";

export async function startStepUpStub(): Promise<FastifyInstance> {
  const stub = Fastify({ logger: false });
  stub.post("/api/auth/step-up/verify-internal", async (req: any) => {
    const b = (req.body || {}) as { token?: string; scope?: string; callerSub?: string };
    if (!b.token || !b.scope || !b.callerSub) return { valid: false, reason: "missing-fields" };
    let p: any;
    try {
      p = await verifyJWT(b.token, { tokenUse: "exchange" });
    } catch {
      return { valid: false, reason: "invalid-or-expired" };
    }
    if (p?.purpose !== "step-up" || p?.token_use !== "step_up") return { valid: false, reason: "wrong-purpose" };
    if (p?.scope !== b.scope) return { valid: false, reason: "scope-mismatch" };
    return { valid: true, jti: p.jti, scope: p.scope };
  });
  await stub.listen({ port: 0, host: "127.0.0.1" });
  stub.server.unref();
  const { port } = stub.server.address() as { port: number };
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
  return stub;
}

/** A step-up grant in `scope` (default config:update). */
export function stepUpGrant(scope = "config:update"): Promise<string> {
  return signJWT({ purpose: "step-up", token_use: "step_up", scope } as any, "5m");
}
