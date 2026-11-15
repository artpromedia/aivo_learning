import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { identityRouteLog } from "./route-log.js";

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
function bucketKey(subject: string, seconds: number, now: number) {
  const secret = process.env.AUTH_RATE_LIMIT_HMAC_KEY || process.env.INTERNAL_SERVICE_TOKEN;
  if (!secret && [process.env.NODE_ENV, process.env.ENV].some(v => v === "production" || v === "staging")) throw new Error("auth_abuse_key_unavailable");
  const digest = createHmac("sha256", secret || "local-auth-rate-test-only").update(subject).digest("hex");
  const window = Math.floor(now / (seconds * 1000));
  const retryAfterSeconds = Math.max(1, Math.ceil(((window + 1) * seconds * 1000 - now) / 1000));
  return { digest, window, retryAfterSeconds };
}

export async function consumeAuthBucket(db: any, purpose: string, subject: string, limit: number, seconds: number, now = Date.now()) {
  const { digest, window, retryAfterSeconds } = bucketKey(subject, seconds, now);
  const result = await db.execute(sql`INSERT INTO auth_request_buckets(purpose,subject_hash,window_start,attempts,expires_at) VALUES(${purpose},${digest},${window},1,to_timestamp(${(window + 1) * seconds})) ON CONFLICT(purpose,subject_hash,window_start) DO UPDATE SET attempts = LEAST(auth_request_buckets.attempts + 1, ${limit + 1}) RETURNING attempts`);
  const row = (Array.isArray(result) ? result : result.rows)[0];
  return { allowed: Number(row.attempts) <= limit, retryAfterSeconds };
}

/** Read the bucket WITHOUT recording an attempt: refused once `limit` attempts are already recorded in the window. */
export async function peekAuthBucket(db: any, purpose: string, subject: string, limit: number, seconds: number, now = Date.now()) {
  const { digest, window, retryAfterSeconds } = bucketKey(subject, seconds, now);
  const result = await db.execute(sql`SELECT attempts FROM auth_request_buckets WHERE purpose = ${purpose} AND subject_hash = ${digest} AND window_start = ${window}`);
  const row = (Array.isArray(result) ? result : result.rows)[0];
  const attempts = row ? Number(row.attempts) : 0;
  return { allowed: attempts < limit, attempts, retryAfterSeconds };
}

/** Drop the bucket for the current window (a proven credential holder owes no cooldown). */
export async function clearAuthBucket(db: any, purpose: string, subject: string, seconds: number, now = Date.now()) {
  const { digest, window } = bucketKey(subject, seconds, now);
  await db.execute(sql`DELETE FROM auth_request_buckets WHERE purpose = ${purpose} AND subject_hash = ${digest} AND window_start = ${window}`);
}

const PASSWORD_PATHS = new Set(["/api/auth/login", "/api/auth/admin-login", "/api/auth/district-login"]);
/** Per-IP: every password attempt counts (the coarse abuse control). */
const LOGIN_IP_LIMIT = 100;
/**
 * Per-account: FAILED password attempts only. Brute force is a stream of
 * wrong passwords; a correct one proves the credential holder, so it clears
 * the account's window instead of spending it. Counting successes locked
 * the staging E2E parent out for whole 10-minute windows (Deploy — Staging
 * #1065–#1071: the fixture controller and the browser journeys sign the
 * same account in ~12 times per test) while stopping no attack the failure
 * count does not already stop. The per-IP bucket still counts everything.
 */
const LOGIN_ACCOUNT_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 600;

function loginEmail(request: { body?: unknown }): string {
  return String((request.body as any)?.email ?? "").trim().toLowerCase().slice(0, 320);
}

/** MFA-pending is a correct password without a session yet: neither a failure nor a reason to clear. */
function mfaPending(payload: unknown): boolean {
  if (typeof payload !== "string") return false;
  try {
    return (JSON.parse(payload) as { mfaPending?: unknown })?.mfaPending === true;
  } catch {
    return false;
  }
}

export function registerAuthAbuseGuard(app: FastifyInstance, db: any) {
  canonicalWebOrigin();
  app.addHook("preValidation", async (request, reply) => {
    if (request.method !== "POST") return;
    const path = request.url.split("?")[0];
    const recovery = path === "/api/auth/forgot-password";
    if (!recovery && !PASSWORD_PATHS.has(path)) return;
    const email = loginEmail(request);
    try {
      let ip: { allowed: boolean; retryAfterSeconds: number };
      let account: { allowed: boolean; retryAfterSeconds: number };
      if (recovery) {
        // Every recovery request sends mail: both buckets count the request itself.
        ip = await consumeAuthBucket(db, "reset-ip", request.ip, 20, 600);
        account = await consumeAuthBucket(db, "reset-account", email, 1, 60);
      } else {
        ip = await consumeAuthBucket(db, "login-ip", request.ip, LOGIN_IP_LIMIT, LOGIN_WINDOW_SECONDS);
        // The account bucket is read here and written by the onSend hook
        // below, once the outcome is known.
        account = await peekAuthBucket(db, "login-account", email, LOGIN_ACCOUNT_LIMIT, LOGIN_WINDOW_SECONDS);
      }
      if (!ip.allowed || !account.allowed) {
        const retry = Math.max(!ip.allowed ? ip.retryAfterSeconds : 0, !account.allowed ? account.retryAfterSeconds : 0);
        return reply.header("retry-after", String(retry)).code(429).send({ error: "auth_cooldown", retryAfterSeconds: retry });
      }
      // Expiry is independent of the subject; bounded cleanup avoids storing
      // indefinite pseudonymous request history on active auth services.
      await db.execute(sql`DELETE FROM auth_request_buckets WHERE ctid IN (SELECT ctid FROM auth_request_buckets WHERE expires_at < now() - interval '1 day' LIMIT 100)`);
    } catch (error) {
      identityRouteLog.logger.error({ event: "auth_abuse_store_unavailable" }, "Authentication rate store unavailable");
      return reply.header("retry-after", "5").code(503).send({ error: "auth_temporarily_unavailable", retryAfterSeconds: 5 });
    }
  });
  // Account bookkeeping by OUTCOME: a refused credential (401) or a refused
  // door (403) spends one of the account's attempts; a minted session clears
  // the window. 429/5xx and MFA-pending leave it untouched. Bookkeeping can
  // never change a decided response: a store error is logged, not surfaced.
  app.addHook("onSend", async (request, reply, payload) => {
    if (request.method !== "POST" || !PASSWORD_PATHS.has(request.url.split("?")[0])) return payload;
    const email = loginEmail(request);
    if (!email) return payload;
    const status = reply.statusCode;
    try {
      if (status === 401 || status === 403) {
        await consumeAuthBucket(db, "login-account", email, LOGIN_ACCOUNT_LIMIT, LOGIN_WINDOW_SECONDS);
      } else if (status >= 200 && status < 300 && !mfaPending(payload)) {
        await clearAuthBucket(db, "login-account", email, LOGIN_WINDOW_SECONDS);
      }
    } catch {
      identityRouteLog.logger.error({ event: "auth_abuse_store_unavailable", phase: "outcome" }, "Authentication rate store unavailable");
    }
    return payload;
  });
}
