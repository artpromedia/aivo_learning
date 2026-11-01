import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";

export function canonicalWebOrigin(env: NodeJS.ProcessEnv = process.env): string {
  // Same precedence as webOriginFor (routes/auth.ts): WEB_APP_URL is optional
  // in the boot contract, and the shared APP_URL is the public app origin.
  const configured = env.WEB_APP_URL || env.APP_URL;
  if (!configured && ![env.NODE_ENV, env.ENV].some(v => v === "production" || v === "staging")) return "http://localhost:3000";
  let parsed: URL;
  try { parsed = new URL(configured ?? ""); } catch { throw new Error("WEB_APP_URL must be a configured canonical origin"); }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/" || !["https:", "http:"].includes(parsed.protocol)) throw new Error("WEB_APP_URL must be a canonical origin");
  if ([env.NODE_ENV, env.ENV].some(v => v === "production" || v === "staging") && parsed.protocol !== "https:") throw new Error("WEB_APP_URL requires HTTPS");
  return parsed.origin;
}

/** A fixed bucket cannot be extended by an attack during a cooldown.
 * HMAC subjects avoid retaining raw account/email/IP values in rate storage.
 */
export async function consumeAuthBucket(db: any, purpose: string, subject: string, limit: number, seconds: number, now = Date.now()) {
  const secret = process.env.AUTH_RATE_LIMIT_HMAC_KEY || process.env.INTERNAL_SERVICE_TOKEN;
  if (!secret && [process.env.NODE_ENV, process.env.ENV].some(v => v === "production" || v === "staging")) throw new Error("auth_abuse_key_unavailable");
  const digest = createHmac("sha256", secret || "local-auth-rate-test-only").update(subject).digest("hex");
  const window = Math.floor(now / (seconds * 1000));
  const result = await db.execute(sql`INSERT INTO auth_request_buckets(purpose,subject_hash,window_start,attempts,expires_at) VALUES(${purpose},${digest},${window},1,to_timestamp(${(window + 1) * seconds})) ON CONFLICT(purpose,subject_hash,window_start) DO UPDATE SET attempts = LEAST(auth_request_buckets.attempts + 1, ${limit + 1}) RETURNING attempts`);
  const row = (Array.isArray(result) ? result : result.rows)[0];
  return { allowed: Number(row.attempts) <= limit, retryAfterSeconds: Math.max(1, Math.ceil(((window + 1) * seconds * 1000 - now) / 1000)) };
}

const PASSWORD_PATHS = new Set(["/api/auth/login", "/api/auth/admin-login", "/api/auth/district-login"]);
export function registerAuthAbuseGuard(app: FastifyInstance, db: any) {
  canonicalWebOrigin();
  app.addHook("preValidation", async (request, reply) => {
    if (request.method !== "POST") return;
    const path = request.url.split("?")[0];
    const recovery = path === "/api/auth/forgot-password";
    if (!recovery && !PASSWORD_PATHS.has(path)) return;
    const email = String((request.body as any)?.email ?? "").trim().toLowerCase().slice(0, 320);
    try {
      const ip = await consumeAuthBucket(db, recovery ? "reset-ip" : "login-ip", request.ip, recovery ? 20 : 100, 600);
      const account = await consumeAuthBucket(db, recovery ? "reset-account" : "login-account", email, recovery ? 1 : 10, recovery ? 60 : 600);
      if (!ip.allowed || !account.allowed) {
        const retry = Math.max(!ip.allowed ? ip.retryAfterSeconds : 0, !account.allowed ? account.retryAfterSeconds : 0);
        return reply.header("retry-after", String(retry)).code(429).send({ error: "auth_cooldown", retryAfterSeconds: retry });
      }
      // Expiry is independent of the subject; bounded cleanup avoids storing
      // indefinite pseudonymous request history on active auth services.
      await db.execute(sql`DELETE FROM auth_request_buckets WHERE ctid IN (SELECT ctid FROM auth_request_buckets WHERE expires_at < now() - interval '1 day' LIMIT 100)`);
    } catch (error) {
      request.log.error({ event: "auth_abuse_store_unavailable" }, "Authentication rate store unavailable");
      return reply.header("retry-after", "5").code(503).send({ error: "auth_temporarily_unavailable", retryAfterSeconds: 5 });
    }
  });
}
