/**
 * D20 Phase B Proposal 1: Verified Provider OAuth Sign-In
 * (Clever for students & teachers; optional district-enabled Google sign-in for students).
 *
 * - Optional alongside standard Aivo sign-in (email/password, PIN, QR badge).
 * - Replaces the closed unverified instant-login route (N1 / 40b6dbaa3).
 * - Always verifies the provider token server-side before minting a session.
 * - Binds ONLY to an existing rostered Aivo account in `user_external_identities`
 *   (or verified district learner email for Google student SSO) — NEVER creates an
 *   account at sign-in.
 */
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  learners,
  sessions,
  ssoOauthTransactions,
  tenants,
  userExternalIdentities,
  users,
} from "@aivo/db";
import { signAccessToken } from "../lib/jwt.js";
import { refreshTtlMs } from "../services/admin-session.js";
import { setSurfaceCookie } from "../lib/surface-cookie.js";
import { hasLiveStudentDataConsent } from "../services/roster-core.js";

const OAUTH_TX_TTL_MS = 10 * 60 * 1000;
const ALLOWED_CLEVER_ROLES = new Set(["LEARNER", "TEACHER"]);

export interface VerifiedProviderSsoOptions {
  fetchFn?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function pkceChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

/**
 * Browser binding for an OAuth transaction.
 *
 * A single-use `state` held on the server says that a sign-in was started. It
 * does not say WHERE. Without more, whoever presents an unused callback link is
 * signed in: a person can start a sign-in, authenticate as themselves at the
 * provider, and pass the callback link to someone else, whose browser then
 * holds the first person's session.
 *
 * So the start route gives the browser a random value in an HttpOnly cookie,
 * and the transaction is stored under the hash of state AND that value. The
 * callback can only find the transaction with both. A browser without the
 * cookie, or with another browser's, matches no row: it is refused, and the
 * transaction stays unconsumed for the browser that started it.
 *
 * Each transaction has a cookie of its own, named after its state, so two
 * sign-ins started at the same moment in one browser cannot overwrite each
 * other's value. The value is never sent to the provider or returned in a
 * response body, and the callback removes the cookie once the transaction is
 * consumed.
 */
const BROWSER_BINDING_TTL_SECONDS = Math.floor(OAUTH_TX_TTL_MS / 1000);
const BROWSER_BINDING_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/**
 * Unfinished sign-ins one browser may hold at a time. Each leaves a cookie
 * that the browser sends with every request to this host until it expires, so
 * a client that starts sign-ins in a loop could otherwise grow the Cookie
 * header past what the ingress accepts and lock itself out of the host.
 */
const BROWSER_BINDING_MAX_PENDING = 8;

function browserBindingIsSecure(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

/**
 * `__Host-` makes the browser accept the cookie only from this host over
 * HTTPS, so a sibling subdomain cannot plant a value of its own choosing. It
 * needs Secure, so plain-HTTP development and tests use the bare name. The
 * suffix is a prefix of the state's hash: it tells the callback which cookie
 * belongs to the state it was handed, and says nothing about the value.
 */
function browserBindingCookieBase(): string {
  return browserBindingIsSecure() ? "__Host-aivo_sso_b_" : "aivo_sso_b_";
}

function browserBindingCookieName(state: string): string {
  return `${browserBindingCookieBase()}${sha256Hex(state).slice(0, 16)}`;
}

/** The binding cookies of unfinished sign-ins that this request carries. */
function pendingBrowserBindingNames(req: any): string[] {
  const base = browserBindingCookieBase();
  return Object.keys(req.cookies ?? {}).filter(
    (name) => name.startsWith(base) && /^[0-9a-f]{16}$/.test(name.slice(base.length)),
  );
}

function browserBindingCookieOptions() {
  return {
    httpOnly: true,
    secure: browserBindingIsSecure(),
    sameSite: "lax" as const,
    path: "/",
  };
}

function readBrowserBinding(req: any, state: string): string | null {
  const raw = req.cookies?.[browserBindingCookieName(state)];
  return typeof raw === "string" && BROWSER_BINDING_PATTERN.test(raw) ? raw : null;
}

/**
 * What a start route will do to the browser's cookies, decided before the
 * transaction is stored and carried out only after it is. A start that fails
 * to store its transaction must leave the browser as it found it; otherwise a
 * failed start could take away the cookies of sign-ins still in flight.
 */
interface BrowserBindingPlan {
  binding: string;
  evict: string[];
}

/**
 * A browser already holding the most unfinished sign-ins allowed has those
 * cookies removed: the sign-in being started is the one the person is waiting
 * for, and refusing it would keep them out until the old cookies expire. The
 * older transactions can then no longer be completed and must be started
 * again. The limit is counted from the cookies this request carries, so starts
 * that arrive before each other's cookies do can exceed it together.
 */
function planBrowserBinding(req: any): BrowserBindingPlan {
  const pending = pendingBrowserBindingNames(req);
  return {
    binding: crypto.randomBytes(32).toString("base64url"),
    evict: pending.length >= BROWSER_BINDING_MAX_PENDING ? pending : [],
  };
}

/** Gives the stored transaction its cookie and removes the ones the plan names. */
function applyBrowserBinding(reply: any, state: string, plan: BrowserBindingPlan): void {
  for (const name of plan.evict) reply.clearCookie(name, browserBindingCookieOptions());
  reply.setCookie(browserBindingCookieName(state), plan.binding, {
    ...browserBindingCookieOptions(),
    maxAge: BROWSER_BINDING_TTL_SECONDS,
  });
}

function clearBrowserBinding(reply: any, state: string): void {
  reply.clearCookie(browserBindingCookieName(state), browserBindingCookieOptions());
}

function boundStateHash(state: string, browserBinding: string): string {
  return sha256Hex(`${state}.${browserBinding}`);
}

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

async function mintVerifiedSession(
  db: any,
  reply: any,
  user: any,
  learner: any | null,
  provider: "clever" | "google",
  amr: string[],
) {
  const sessionId = crypto.randomUUID();
  const authTime = new Date();
  const role = String(user.role).toUpperCase();
  const accessToken = await signAccessToken(
    {
      sub: user.id,
      ...(learner ? { learnerId: learner.id } : {}),
      tenantId: user.tenantId,
      role,
      email: user.email ?? undefined,
      name: user.name,
      sid: sessionId,
      auth_time: Math.floor(authTime.getTime() / 1000),
    },
    { amr },
  );

  const rawRefreshToken = crypto.randomUUID();
  const ttlMs = refreshTtlMs(role as any);
  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    refreshToken: sha256Hex(rawRefreshToken),
    expiresAt: new Date(Date.now() + ttlMs),
    provider,
    amr: JSON.stringify(amr),
    acr: "aal1",
    authenticatedAt: authTime,
  });

  reply.setCookie("refreshToken", rawRefreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ttlMs / 1000),
  });
  await setSurfaceCookie(reply, role);

  return {
    accessToken,
    sessionId,
    provider,
    user: {
      id: user.id,
      role,
      tenantId: user.tenantId,
      email: user.email ?? null,
      name: user.name ?? null,
    },
    ...(learner
      ? {
          learner: {
            id: learner.id,
            name: learner.name ?? user.name ?? null,
            gradeLevel: learner.gradeLevel ?? null,
          },
        }
      : {}),
  };
}

async function safeAudit(db: any, entry: Record<string, unknown>) {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: (entry.tenantId as string) ?? null,
      userId: (entry.userId as string) ?? null,
      eventType: String(entry.action ?? "AUTH_SSO_EVENT"),
      resourceType: String(entry.entityType ?? "sso_oauth_transaction"),
      resourceId: (entry.entityId as string) ?? null,
      details: (entry.details as Record<string, unknown>) ?? {},
      ipAddress: (entry.ipAddress as string) ?? null,
      userAgent: null,
    });
  } catch {
    // Non-blocking audit fallback in isolated test harnesses without full audit triggers
  }
}

export async function registerVerifiedProviderSsoRoutes(
  app: FastifyInstance,
  opts: VerifiedProviderSsoOptions = {},
) {
  const db = (app as any).db;
  const fetchFn = opts.fetchFn ?? globalThis.fetch;
  const getEnv = () => opts.env ?? process.env;

  /**
   * GET /api/auth/sso/clever/start?tenantId=<uuid>
   * Public: creates a single-use PKCE + state transaction, bound to this browser by a
   * cookie, and returns the Clever authorize URL. The browser itself must make this
   * request (a redirect, or a fetch with credentials), or it never holds the cookie
   * the callback needs.
   */
  app.get("/api/auth/sso/clever/start", async (req: any, reply: any) => {
    const env = getEnv();
    const clientId = env.CLEVER_CLIENT_ID?.trim();
    const clientSecret = env.CLEVER_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return reply.code(503).send({
        error: "provider_not_configured",
        message: "Clever sign-in is not configured on this environment.",
      });
    }

    const tenantId = String(req.query?.tenantId ?? "").trim();
    if (!tenantId) {
      return reply.code(400).send({ error: "tenant_id_required" });
    }
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) {
      return reply.code(404).send({ error: "tenant_not_found" });
    }

    const state = crypto.randomBytes(24).toString("base64url");
    const browserBinding = planBrowserBinding(req);
    const stateHash = boundStateHash(state, browserBinding.binding);
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const redirectUri =
      env.CLEVER_SSO_REDIRECT_URI?.trim() ||
      "https://api.aivolearning.com/api/auth/sso/clever/callback";

    await db.insert(ssoOauthTransactions).values({
      tenantId: tenant.id,
      provider: "clever",
      stateHash,
      codeVerifier,
      redirectUri,
      expiresAt: new Date(Date.now() + OAUTH_TX_TTL_MS),
    });
    applyBrowserBinding(reply, state, browserBinding);

    const authorizeUrl = new URL("https://clever.com/oauth/authorize");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "read:user_id");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", pkceChallenge(codeVerifier));
    authorizeUrl.searchParams.set("code_challenge_method", "S256");

    await safeAudit(db, {
      tenantId: tenant.id,
      action: "auth.sso.clever.started",
      entityType: "sso_oauth_transaction",
      entityId: stateHash,
      ipAddress: clientIp(req),
      details: { provider: "clever" },
    });

    if (String(req.query?.redirect ?? "") === "1") {
      return reply.redirect(authorizeUrl.toString());
    }
    return reply.header("cache-control", "no-store").send({
      authorizationUrl: authorizeUrl.toString(),
      state,
    });
  });

  /**
   * GET /api/auth/sso/clever/callback?code=...&state=...
   * Public: verifies state (single-use, and only from the browser that started the
   * sign-in), exchanges code server-side at Clever,
   * checks /v3.0/me, resolves existing bound user in `user_external_identities`
   * (never creates an account), enforces consent & suspension, and mints a session.
   */
  app.get("/api/auth/sso/clever/callback", async (req: any, reply: any) => {
    reply.header("cache-control", "no-store");
    const env = getEnv();
    const clientId = env.CLEVER_CLIENT_ID?.trim();
    const clientSecret = env.CLEVER_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return reply.code(503).send({ error: "provider_not_configured" });
    }

    const code = String(req.query?.code ?? "").trim();
    const state = String(req.query?.state ?? "").trim();
    if (!code || !state) {
      return reply.code(400).send({ error: "invalid_state" });
    }

    // The browser that started the sign-in holds the other half of the key.
    // Without it nothing is looked up and nothing is consumed.
    const browserBinding = readBrowserBinding(req, state);
    if (!browserBinding) {
      return reply.code(403).send({ error: "invalid_state" });
    }

    // Atomic single-use state consumption
    const now = new Date();
    const [tx] = await db
      .update(ssoOauthTransactions)
      .set({ consumedAt: now })
      .where(
        and(
          eq(ssoOauthTransactions.provider, "clever"),
          eq(ssoOauthTransactions.stateHash, boundStateHash(state, browserBinding)),
          isNull(ssoOauthTransactions.consumedAt),
          gt(ssoOauthTransactions.expiresAt, now),
        ),
      )
      .returning();

    if (!tx) {
      return reply.code(403).send({ error: "invalid_state" });
    }
    clearBrowserBinding(reply, state);

    // Server-side OAuth code exchange
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetchFn("https://clever.com/oauth/tokens", {
      method: "POST",
      headers: {
        authorization: `Basic ${basicAuth}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        code,
        grant_type: "authorization_code",
        redirect_uri: tx.redirectUri,
        code_verifier: tx.codeVerifier,
      }),
    }).catch(() => null);

    if (!tokenRes || !tokenRes.ok) {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        action: "auth.sso.clever.refused",
        entityType: "sso_oauth_transaction",
        entityId: tx.id,
        ipAddress: clientIp(req),
        details: { reason: "token_exchange_failed" },
      });
      return reply.code(403).send({ error: "token_exchange_failed" });
    }
    const tokenJson: any = await tokenRes.json().catch(() => null);
    const providerAccessToken = String(tokenJson?.access_token ?? "").trim();
    if (!providerAccessToken) {
      return reply.code(403).send({ error: "token_exchange_failed" });
    }

    // Server-side identity verification via Clever /v3.0/me
    const meRes = await fetchFn("https://api.clever.com/v3.0/me", {
      headers: { authorization: `Bearer ${providerAccessToken}` },
    }).catch(() => null);
    if (!meRes || !meRes.ok) {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        action: "auth.sso.clever.refused",
        entityType: "sso_oauth_transaction",
        entityId: tx.id,
        ipAddress: clientIp(req),
        details: { reason: "identity_verification_failed" },
      });
      return reply.code(403).send({ error: "identity_verification_failed" });
    }
    const meJson: any = await meRes.json().catch(() => null);
    const cleverUserId = String(meJson?.data?.id ?? "").trim();
    const cleverDistrictId = meJson?.data?.district ? String(meJson.data.district).trim() : null;
    if (!cleverUserId) {
      return reply.code(403).send({ error: "identity_verification_failed" });
    }

    // Tenant district check (when tenant pins cleverDistrictId)
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tx.tenantId)).limit(1);
    const expectedDistrictId = (tenant?.settings as any)?.cleverDistrictId;
    if (expectedDistrictId && cleverDistrictId && String(expectedDistrictId) !== cleverDistrictId) {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        action: "auth.sso.clever.refused",
        entityType: "sso_oauth_transaction",
        entityId: tx.id,
        ipAddress: clientIp(req),
        details: { reason: "district_mismatch", cleverDistrictId },
      });
      return reply.code(403).send({ error: "district_mismatch" });
    }

    // Resolve bound Aivo user strictly inside tx.tenantId — NEVER auto-create an account
    const [binding] = await db
      .select()
      .from(userExternalIdentities)
      .where(
        and(
          eq(userExternalIdentities.tenantId, tx.tenantId),
          eq(userExternalIdentities.provider, "clever"),
          eq(userExternalIdentities.externalUserId, cleverUserId),
          isNull(userExternalIdentities.revokedAt),
        ),
      )
      .limit(1);

    if (!binding) {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        action: "auth.sso.clever.refused",
        entityType: "sso_oauth_transaction",
        entityId: tx.id,
        ipAddress: clientIp(req),
        details: { reason: "account_not_rostered", externalUserId: cleverUserId },
      });
      return reply.code(403).send({
        error: "account_not_rostered",
        message: "No rostered Aivo account is linked to this Clever user in your district.",
      });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, binding.userId), eq(users.tenantId, tx.tenantId)))
      .limit(1);

    if (!user || !ALLOWED_CLEVER_ROLES.has(String(user.role).toUpperCase())) {
      return reply.code(403).send({ error: "account_not_rostered" });
    }
    if ((user as any).status && String((user as any).status).toLowerCase() !== "active") {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        userId: user.id,
        action: "auth.sso.clever.refused",
        entityType: "user",
        entityId: user.id,
        ipAddress: clientIp(req),
        details: { reason: "user_suspended" },
      });
      return reply.code(403).send({ error: "user_suspended" });
    }

    let learnerRow: any = null;
    if (String(user.role).toUpperCase() === "LEARNER") {
      const consentOk = await hasLiveStudentDataConsent(db, tx.tenantId);
      if (!consentOk) {
        await safeAudit(db, {
          tenantId: tx.tenantId,
          userId: user.id,
          action: "auth.sso.clever.refused",
          entityType: "user",
          entityId: user.id,
          ipAddress: clientIp(req),
          details: { reason: "consent_missing" },
        });
        return reply.code(403).send({ error: "consent_missing" });
      }
      const [foundLearner] = await db
        .select()
        .from(learners)
        .where(and(eq(learners.userId, user.id), eq(learners.tenantId, tx.tenantId)))
        .limit(1);
      if (!foundLearner) {
        return reply.code(403).send({ error: "account_not_rostered" });
      }
      learnerRow = foundLearner;
    }

    const sessionPayload = await mintVerifiedSession(
      db,
      reply,
      user,
      learnerRow,
      "clever",
      ["oauth", "clever"],
    );

    await safeAudit(db, {
      tenantId: tx.tenantId,
      userId: user.id,
      action: "auth.sso.clever.succeeded",
      entityType: "session",
      entityId: sessionPayload.sessionId,
      ipAddress: clientIp(req),
      details: { role: user.role, externalUserId: cleverUserId },
    });

    return reply.code(200).send(sessionPayload);
  });

  /**
   * GET /api/auth/sso/google/student/start?tenantId=<uuid>
   * Optional Google student sign-in; fails gracefully when Google is not configured (choice #9)
   * or when the district has not enabled googleStudentSsoEnabled.
   */
  app.get("/api/auth/sso/google/student/start", async (req: any, reply: any) => {
    reply.header("cache-control", "no-store");
    const env = getEnv();
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return reply.code(503).send({
        error: "provider_not_configured",
        message: "Google sign-in is not configured on this environment yet.",
      });
    }

    const tenantId = String(req.query?.tenantId ?? "").trim();
    if (!tenantId) {
      return reply.code(400).send({ error: "tenant_id_required" });
    }
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) {
      return reply.code(404).send({ error: "tenant_not_found" });
    }
    if (!(tenant.settings as any)?.googleStudentSsoEnabled) {
      return reply.code(403).send({
        error: "provider_not_enabled",
        message: "Google student sign-in is not enabled for this district.",
      });
    }

    const state = crypto.randomBytes(24).toString("base64url");
    const browserBinding = planBrowserBinding(req);
    const stateHash = boundStateHash(state, browserBinding.binding);
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const redirectUri =
      env.GOOGLE_STUDENT_SSO_REDIRECT_URI?.trim() ||
      "https://api.aivolearning.com/api/auth/sso/google/student/callback";

    await db.insert(ssoOauthTransactions).values({
      tenantId: tenant.id,
      provider: "google",
      stateHash,
      codeVerifier,
      redirectUri,
      expiresAt: new Date(Date.now() + OAUTH_TX_TTL_MS),
    });
    applyBrowserBinding(reply, state, browserBinding);

    const authorizeUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid email profile");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", pkceChallenge(codeVerifier));
    authorizeUrl.searchParams.set("code_challenge_method", "S256");

    return reply.send({ authorizationUrl: authorizeUrl.toString(), state });
  });

  /**
   * GET /api/auth/sso/google/student/callback?code=...&state=...
   * Verifies single-use state + Google token server-side, resolves existing rostered
   * LEARNER only (never creates an account), enforces district consent, mints session.
   */
  app.get("/api/auth/sso/google/student/callback", async (req: any, reply: any) => {
    reply.header("cache-control", "no-store");
    const env = getEnv();
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return reply.code(503).send({ error: "provider_not_configured" });
    }

    const code = String(req.query?.code ?? "").trim();
    const state = String(req.query?.state ?? "").trim();
    if (!code || !state) {
      return reply.code(400).send({ error: "invalid_state" });
    }

    const browserBinding = readBrowserBinding(req, state);
    if (!browserBinding) {
      return reply.code(403).send({ error: "invalid_state" });
    }

    const now = new Date();
    const [tx] = await db
      .update(ssoOauthTransactions)
      .set({ consumedAt: now })
      .where(
        and(
          eq(ssoOauthTransactions.provider, "google"),
          eq(ssoOauthTransactions.stateHash, boundStateHash(state, browserBinding)),
          isNull(ssoOauthTransactions.consumedAt),
          gt(ssoOauthTransactions.expiresAt, now),
        ),
      )
      .returning();

    if (!tx) {
      return reply.code(403).send({ error: "invalid_state" });
    }
    clearBrowserBinding(reply, state);

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tx.tenantId)).limit(1);
    if (!(tenant?.settings as any)?.googleStudentSsoEnabled) {
      return reply.code(403).send({ error: "provider_not_enabled" });
    }

    const tokenRes = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: tx.redirectUri,
        grant_type: "authorization_code",
        code_verifier: tx.codeVerifier,
      }).toString(),
    }).catch(() => null);

    if (!tokenRes || !tokenRes.ok) {
      return reply.code(403).send({ error: "token_exchange_failed" });
    }
    const tokenJson: any = await tokenRes.json().catch(() => null);
    const providerAccessToken = String(tokenJson?.access_token ?? "").trim();
    if (!providerAccessToken) {
      return reply.code(403).send({ error: "token_exchange_failed" });
    }

    const userInfoRes = await fetchFn("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${providerAccessToken}` },
    }).catch(() => null);
    if (!userInfoRes || !userInfoRes.ok) {
      return reply.code(403).send({ error: "identity_verification_failed" });
    }
    const info: any = await userInfoRes.json().catch(() => null);
    const googleSub = String(info?.sub ?? "").trim();
    const email = info?.email_verified && info?.email ? String(info.email).trim().toLowerCase() : null;
    if (!googleSub) {
      return reply.code(403).send({ error: "identity_verification_failed" });
    }

    let user: any = null;
    const [binding] = await db
      .select()
      .from(userExternalIdentities)
      .where(
        and(
          eq(userExternalIdentities.tenantId, tx.tenantId),
          eq(userExternalIdentities.provider, "google"),
          eq(userExternalIdentities.externalUserId, googleSub),
          isNull(userExternalIdentities.revokedAt),
        ),
      )
      .limit(1);

    if (binding) {
      const [u] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, binding.userId), eq(users.tenantId, tx.tenantId)))
        .limit(1);
      user = u ?? null;
    } else if (email) {
      const [u] = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.tenantId, tx.tenantId),
            eq(users.role, "LEARNER"),
            sql`lower(${users.email}) = ${email}`,
          ),
        )
        .limit(1);
      user = u ?? null;
    }

    if (!user || String(user.role).toUpperCase() !== "LEARNER") {
      await safeAudit(db, {
        tenantId: tx.tenantId,
        action: "auth.sso.google_student.refused",
        entityType: "sso_oauth_transaction",
        entityId: tx.id,
        ipAddress: clientIp(req),
        details: { reason: "account_not_rostered" },
      });
      return reply.code(403).send({ error: "account_not_rostered" });
    }

    const consentOk = await hasLiveStudentDataConsent(db, tx.tenantId);
    if (!consentOk) {
      return reply.code(403).send({ error: "consent_missing" });
    }
    const [learnerRow] = await db
      .select()
      .from(learners)
      .where(and(eq(learners.userId, user.id), eq(learners.tenantId, tx.tenantId)))
      .limit(1);
    if (!learnerRow) {
      return reply.code(403).send({ error: "account_not_rostered" });
    }

    const sessionPayload = await mintVerifiedSession(
      db,
      reply,
      user,
      learnerRow,
      "google",
      ["oauth", "google"],
    );

    await safeAudit(db, {
      tenantId: tx.tenantId,
      userId: user.id,
      action: "auth.sso.google_student.succeeded",
      entityType: "session",
      entityId: sessionPayload.sessionId,
      ipAddress: clientIp(req),
      details: { externalUserId: googleSub },
    });

    return reply.code(200).send(sessionPayload);
  });
}
