/**
 * Test-only stub of identity-svc `/api/auth/step-up/verify-internal`
 * (ninth red-team round, verification fold-back).
 *
 * admin-svc high-risk routes now DELEGATE step-up verification to
 * identity-svc (single-use jti + sub + sid + stepUpCtx binding) instead of
 * verifying locally. In unit tests there is no identity-svc, so this stub
 * stands in: it verifies the token's signature + step_up family + exact
 * scope (enough for the accept/reject assertions these route tests make)
 * and returns identity's `{valid}` shape. The REAL single-use jti / sub /
 * sid / stepUpCtx enforcement is covered by identity-svc's own suite.
 *
 * One stub per test process; the URL is published via IDENTITY_SVC_URL,
 * which the delegating helper reads at call time.
 */
let started: Promise<void> | null = null;

export function ensureStubIdentity(): Promise<void> {
  if (started) return started;
  started = (async () => {
    const Fastify = (await import("fastify")).default;
    const { verifyJWT } = await import("@aivo/security");
    const app = Fastify();
    app.post("/api/auth/step-up/verify-internal", async (req: any) => {
      const b = (req.body || {}) as {
        token?: string;
        scope?: string;
        callerSub?: string;
      };
      if (!b.token || !b.scope || !b.callerSub) return { valid: false, reason: "missing-fields" };
      let p: any;
      try {
        p = await verifyJWT(b.token, { tokenUse: "exchange" });
      } catch {
        return { valid: false, reason: "invalid-or-expired" };
      }
      if (p?.purpose !== "step-up" || p?.token_use !== "step_up") {
        return { valid: false, reason: "wrong-purpose" };
      }
      if (p?.scope !== b.scope) return { valid: false, reason: "scope-mismatch" };
      return { valid: true, jti: p.jti, scope: p.scope };
    });
    // identity-svc's workforce context read. Like the real route, a bearer
    // that is not a verified workforce access token is refused 401
    // workforce_bearer_required (so a legacy-plane PLATFORM_ADMIN token
    // resolves to "no workforce authority", never to an outage). The stub
    // holds no workforce sessions, so a real workforce bearer is answered
    // as an unavailable authority rather than invented.
    const { verifiedWorkforceBearer } = await import("@aivo/security");
    app.get("/api/staff/v1/me", async (req: any, reply: any) => {
      if (!(await verifiedWorkforceBearer(req.headers.authorization))) {
        return reply.code(401).send({ error: "workforce_bearer_required" });
      }
      return reply.code(503).send({ error: "authority_unavailable" });
    });
    await app.listen({ port: 0, host: "127.0.0.1" });
    // Don't keep `node --test` alive: this singleton stub is never closed,
    // so unref its listener or the process hangs at the end of the run.
    app.server.unref();
    const addr = app.server.address() as { port: number };
    process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${addr.port}`;
    process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
  })();
  return started;
}
