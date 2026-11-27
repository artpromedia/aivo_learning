/**
 * Sprint 6: SAML 2.0 SSO routes (per-tenant).
 *
 * Endpoints:
 *   GET  /api/sso/saml/:slug/metadata       — SP metadata XML for IdP setup
 *   GET  /api/sso/saml/:slug/login          — Initiate SP-initiated login (302)
 *   POST /api/sso/saml/:slug/acs            — Assertion consumer (HTTP-POST)
 *   GET  /api/sso/saml/:slug/slo            — Single-logout (HTTP-Redirect)
 *   POST /api/sso/saml/:slug/slo            — Single-logout (HTTP-POST)
 *   POST /api/auth/discover                  — Resolve email -> { mode, ssoLoginUrl }
 *
 * The IdP cert and SP private key are stored encrypted in
 * `district_settings.sso_config` and decrypted on demand by `@aivo/sso`.
 *
 * PLATFORM_ADMIN logins NEVER go through district SSO — the break-glass
 * password+MFA path lives in /api/auth/admin-login. SAML JIT here can only
 * provision DISTRICT_ADMIN, TEACHER, CAREGIVER, THERAPIST.
 */

import { FastifyInstance } from "fastify";
import { eq, and, sql } from "drizzle-orm";
import crypto from "crypto";
import {
  tenants,
  districtSettings,
  users,
  sessions,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { signAccessToken } from "../lib/jwt.js";
import {
  decryptSsoConfig,
  buildSaml,
  extractEmail,
  extractName,
  mapRole,
  type StoredSsoConfig,
  type DecryptedSsoConfig,
} from "@aivo/sso";
import { isInternalRole, refreshTtlMs, recordAdminLogin } from "../services/admin-session.js";
import { emailLogHash } from "@aivo/security";
import { ssoLoginUrlFor } from "../services/oidc-rp.js";
import { setSurfaceCookie } from "../lib/surface-cookie.js";
import { decideSsoAccountAccess, refuseSsoSignIn } from "../lib/sso-account-decision.js";
import {
  getSsoSamlBySlugMetadataSchema,
  getSsoSamlBySlugLoginSchema,
  ssoSamlBySlugAcsSchema,
  getSsoSamlBySlugSloSchema,
  ssoSamlBySlugSloSchema,
} from "./schemas.js";
import { identityRouteLog } from "../lib/route-log.js";
import { resolveRosteredLearnerForSso } from "../services/learner-sso.js";

/**
 * Roles allowed to sign in via district SAML SSO.
 * Staff roles may JIT-provision; LEARNER is strictly rostered-only (never JIT-created).
 */
const SAML_PROVISIONABLE_ROLES = new Set([
  "DISTRICT_ADMIN",
  "TEACHER",
  "CAREGIVER",
  "THERAPIST",
  "LEARNER",
]);

function publicBaseUrl(req: any): string {
  const fromEnv = process.env.IDENTITY_PUBLIC_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0] || "https";
  const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
  return `${proto}://${host}`;
}

function hashRefreshToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

async function loadTenantConfig(
  db: any,
  slug: string,
): Promise<{ tenant: any; config: DecryptedSsoConfig } | null> {
  // `slug` is the tenant UUID — we don't have a separate slug column yet
  // and adding one is out of scope for this sprint.
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, slug)).limit(1);
  if (!tenant) return null;
  const [settings] = await db
    .select()
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenant.id))
    .limit(1);
  if (!settings) return null;
  const stored = (settings.ssoConfig || {}) as StoredSsoConfig;
  if (!stored.enabled || !stored.entryPoint) return null;
  return { tenant, config: decryptSsoConfig(stored) };
}

export async function registerSsoRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * Email-domain discovery. Public, unauthenticated. Returns `mode: "sso"`
   * iff some tenant has SSO enabled with a matching domain. Used by the
   * district login page to render the right form. Never reveals whether a
   * specific account exists.
   */
  app.post(
    "/api/auth/discover",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string", format: "email" } },
        },
      },
    },
    async (req, _reply) => {
      const { email } = req.body as { email: string };
      const domain = email.toLowerCase().split("@")[1];
      if (!domain) return { mode: "password" as const };

      // Scan all enabled SSO configs whose emailDomains include this domain.
      // For modest tenant counts this is fine; index later if it grows.
      const rows = await db
        .select({
          tenantId: districtSettings.tenantId,
          ssoConfig: districtSettings.ssoConfig,
        })
        .from(districtSettings)
        // Sprint B1 — a tenant may enable SAML (top-level `enabled`) and/or
        // OIDC (`oidc.enabled`); match either.
        .where(
          sql`(${districtSettings.ssoConfig}->>'enabled')::boolean = true
              or (${districtSettings.ssoConfig}->'oidc'->>'enabled')::boolean = true`,
        );

      for (const row of rows) {
        const cfg = (row.ssoConfig || {}) as StoredSsoConfig & {
          oidc?: { enabled?: boolean; idpLabel?: string; emailDomains?: string[] };
        };
        const domains = [
          ...(cfg.emailDomains || []),
          ...(cfg.oidc?.emailDomains || []),
        ].map((d) => d.toLowerCase());
        if (!domains.includes(domain)) continue;
        const target = ssoLoginUrlFor(row.tenantId, cfg);
        if (!target) continue;
        return {
          mode: "sso" as const,
          ...target,
          requireSso: !!cfg.requireSso,
        };
      }
      return { mode: "password" as const };
    },
  );

  app.get(
    "/api/sso/saml/:slug/metadata",
    { schema: getSsoSamlBySlugMetadataSchema },
    async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const loaded = await loadTenantConfig(db, slug);
      if (!loaded) return reply.status(404).send({ error: "SSO not configured for this tenant" });
      const saml = buildSaml({
        publicBaseUrl: publicBaseUrl(req),
        tenantSlug: slug,
        config: loaded.config,
      });
      const xml = saml.generateServiceProviderMetadata(null, loaded.config.idpCert ?? null);
      reply.header("Content-Type", "application/xml");
      return xml;
    },
  );

  app.get(
    "/api/sso/saml/:slug/login",
    { schema: getSsoSamlBySlugLoginSchema },
    async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const { returnTo } = req.query as { returnTo?: string };
      const loaded = await loadTenantConfig(db, slug);
      if (!loaded) return reply.status(404).send({ error: "SSO not configured for this tenant" });
      const saml = buildSaml({
        publicBaseUrl: publicBaseUrl(req),
        tenantSlug: slug,
        config: loaded.config,
      });
      try {
        const url = await saml.getAuthorizeUrlAsync(
          returnTo || "/dashboard/district",
          req.headers.host || "",
          {},
        );
        reply.redirect(url);
      } catch (err: any) {
        identityRouteLog.logger.error({ err: err.message, slug }, "saml getAuthorizeUrl failed");
        return reply.status(502).send({ error: "Failed to initiate SSO" });
      }
    },
  );

  app.post("/api/sso/saml/:slug/acs", { schema: ssoSamlBySlugAcsSchema }, async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const loaded = await loadTenantConfig(db, slug);
    if (!loaded) return reply.status(404).send({ error: "SSO not configured for this tenant" });
    const { tenant, config } = loaded;

    const saml = buildSaml({
      publicBaseUrl: publicBaseUrl(req),
      tenantSlug: slug,
      config,
    });

    let profile: any;
    try {
      const result = await saml.validatePostResponseAsync(req.body as any);
      profile = result.profile;
      if (!profile) throw new Error("empty SAML profile");
    } catch (err: any) {
      identityRouteLog.logger.warn({ err: err.message, slug }, "SAML ACS validation failed");
      return reply.status(401).send({ error: "Invalid SAML response" });
    }

    const email = extractEmail(profile, config);
    if (!email) {
      return reply.status(400).send({ error: "SAML response missing email attribute" });
    }
    const name = extractName(profile, config) || email.split("@")[0];
    let role = mapRole(profile, config);

    // PLATFORM_ADMIN is never assignable through this customer SAML rail —
    // the old "platform tenant + signed attribute" carve-out minted a
    // CUSTOMER refresh session for a control-plane role (red-team close-out).
    // Platform operators authenticate on the isolated platform app
    // (/api/auth/admin-login, or its BFF-validated OIDC via
    // /api/auth/admin-sso-exchange). A platform-role assertion here is
    // downgraded, never honoured, so a misconfigured role-attribute mapping
    // can't escalate — and can't lock district staff out either.
    if (role === "PLATFORM_ADMIN") {
      identityRouteLog.logger.warn(
        { slug, emailHash: emailLogHash(email) },
        "SAML JIT: PLATFORM_ADMIN role assertion rejected; downgrading to DISTRICT_ADMIN",
      );
      role = "DISTRICT_ADMIN";
    }

    if (!SAML_PROVISIONABLE_ROLES.has(role)) {
      identityRouteLog.logger.warn({ slug, emailHash: emailLogHash(email), role }, "SAML JIT rejected: role not provisionable via SSO");
      return reply.status(403).send({
        error: "This account role cannot sign in via SSO. Contact your administrator.",
      });
    }

    const externalId = (profile.nameID as string) || email;

    let user: any = null;
    if (role === "LEARNER") {
      // PR2: District learners sign in ONLY when matched to a rostered record
      // in this tenant — never JIT-create a learner from an IdP assertion.
      const rostered = await resolveRosteredLearnerForSso(db, {
        tenantId: tenant.id,
        email,
        externalId,
        provider: "saml",
      });
      if (!rostered.matched) {
        identityRouteLog.logger.warn(
          { slug, emailHash: emailLogHash(email), code: rostered.code },
          "SAML learner sign-in refused: learner not rostered",
        );
        return reply.status(403).send({
          error: rostered.code,
          message: rostered.message,
        });
      }
      user = rostered.user;
    } else {
      // Find-or-provision — ALWAYS scope by tenant. Looking up by email
      // alone would let a malicious IdP for tenant A assert an email that
      // happens to exist in tenant B and receive that user's session.
      const [existing] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, email), eq(users.tenantId, tenant.id)))
        .limit(1);
      user = existing;
      if (!user) {
        // Defense in depth: refuse if the email is already provisioned in
        // any *other* tenant. Cross-tenant email collisions need an admin
        // to resolve manually rather than auto-provisioning a duplicate.
        const [collision] = await db
          .select({ id: users.id, tenantId: users.tenantId })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);
        if (collision && collision.tenantId !== tenant.id) {
          identityRouteLog.logger.warn(
            { slug, emailHash: emailLogHash(email), otherTenant: collision.tenantId },
            "SAML JIT rejected: email belongs to a different tenant",
          );
          return reply.status(409).send({
            error: "This email is already registered with a different organization. Contact support.",
          });
        }
      }
    }
    // Before any JIT provisioning or session: a deactivated account, a
    // stored platform role, then tenant suspension (round 2), each refusal
    // logged with the hashed address and a reason code (P1 review).
    const access = await decideSsoAccountAccess(db, { user: user ?? null, role, tenantId: tenant.id });
    if (!access.allowed) {
      return refuseSsoSignIn(reply, "saml", { slug, email, userId: user?.id ?? null, tenantId: tenant.id }, access);
    }
    let provisioned = false;
    if (!user) {
      const [created] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          email,
          name,
          role,
          emailVerified: true,
          provisionedBy: "saml",
          externalId,
        } as any)
        .returning();
      user = created;
      provisioned = true;
    } else {
      // Refresh last-login + provisioning marker so the audit shows SAML.
      await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          lastLoginIp: clientIp(req),
          provisionedBy: user.provisionedBy || "saml",
          externalId: user.externalId || externalId,
        } as any)
        .where(eq(users.id, user.id));
    }

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: tenant.id,
      userId: user.id,
      eventType: provisioned ? "SAML_JIT_PROVISIONED" : "SAML_LOGIN",
      resourceType: "user",
      resourceId: user.id,
      details: { slug, email, role: user.role, externalId },
      ipAddress: clientIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    // SAML federated login is single-factor from AIVO's perspective.
    // Honest amr (round 8): AIVO never verified a password here — the
    // upstream IdP authenticated by unknown means — so the method claimed
    // is the federation mechanism itself ("saml", a conventional
    // federation marker; not an RFC 8176 value), acr stays aal1, and a
    // subsequent step-up lifts the session to AAL2.
    // Stable session id + persisted federated assurance (round 9): the
    // sessions row records provider/amr/acr/authenticated_at, so every
    // /api/auth/refresh re-mint keeps amr ["saml"] instead of silently
    // downgrading to a context-free token, and the token's sid stays the
    // sessions row id across the whole login session.
    const sessionId = crypto.randomUUID();
    const authTime = new Date();
    const accessToken = await signAccessToken(
      {
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
        name: user.name,
        sid: sessionId,
        auth_time: Math.floor(authTime.getTime() / 1000),
      },
      { amr: ["saml"] },
    );

    const rawRefreshToken = crypto.randomUUID();
    const ttlMs = refreshTtlMs(user.role);
    const hashedRT = hashRefreshToken(rawRefreshToken);
    await db.insert(sessions).values({
      id: sessionId,
      userId: user.id,
      refreshToken: hashedRT,
      expiresAt: new Date(Date.now() + ttlMs),
      provider: "saml",
      amr: JSON.stringify(["saml"]),
      acr: "aal1",
      authenticatedAt: authTime,
    });
    if (isInternalRole(user.role)) {
      await recordAdminLogin(db, user.id, hashedRT, req.headers as any, clientIp(req));
    }

    reply.setCookie("refreshToken", rawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(ttlMs / 1000),
    });
    await setSurfaceCookie(reply, user.role);

    // RelayState carries the original returnTo target (we passed it into
    // getAuthorizeUrlAsync as the `RelayState`). node-saml puts it on the
    // result as `RelayState` when present.
    const body = req.body as any;
    const defaultTarget = user.role === "LEARNER" ? "/learner" : "/dashboard/district";
    const returnTo = (body?.RelayState as string) || defaultTarget;
    return reply.redirect(returnTo);
  });

  // SLO accepts both bindings.
  const sloHandler = async (req: any, reply: any) => {
    const { slug } = req.params as { slug: string };
    const loaded = await loadTenantConfig(db, slug);
    if (!loaded) return reply.status(404).send({ error: "SSO not configured for this tenant" });
    const saml = buildSaml({
      publicBaseUrl: publicBaseUrl(req),
      tenantSlug: slug,
      config: loaded.config,
    });
    try {
      // Accept either binding; node-saml exposes both validators.
      if (req.method === "POST") {
        await saml.validatePostRequestAsync(req.body as any);
      } else {
        await saml.validateRedirectAsync(
          req.query as any,
          (req.raw.url as string).split("?")[1] || "",
        );
      }
    } catch (err: any) {
      identityRouteLog.logger.warn({ err: err.message, slug }, "SAML SLO validation failed");
    }
    reply.clearCookie("refreshToken", { path: "/" });
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: loaded.tenant.id,
      userId: null,
      eventType: "SAML_SLO",
      resourceType: "tenant",
      resourceId: loaded.tenant.id,
      details: { slug, binding: req.method === "POST" ? "POST" : "Redirect" },
      ipAddress: clientIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    reply.redirect(process.env.WEB_DISTRICT_LOGIN_URL || "https://district.aivolearning.com/login");
  };
  app.get(
    "/api/sso/saml/:slug/slo",
    { schema: getSsoSamlBySlugSloSchema },
    async (req: any, reply: any) => {
      // Audit emit lives in sloHandler so this wrapper just delegates.
      await sloHandler(req, reply);
    },
  );
  app.post(
    "/api/sso/saml/:slug/slo",
    { schema: ssoSamlBySlugSloSchema },
    async (req: any, reply: any) => {
      await sloHandler(req, reply);
    },
  );
}
