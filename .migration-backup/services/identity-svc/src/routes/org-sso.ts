/**
 * Packet A7 — org-level SSO management console (admin design doc 09).
 *
 * Endpoints (all requireDistrictAdmin, same gate as /api/district/sso):
 *   GET  /api/org/sso                          → composed OrgSsoState
 *   PUT  /api/org/sso/config                   merge protocol/issuer/clientId/secret/metadataUrl
 *   POST /api/org/sso/domains                  add domain → TXT verification token
 *   POST /api/org/sso/domains/:domain/verify   DNS TXT check (honest false on DNS errors)
 *   PUT  /api/org/sso/mappings                 claim→field mapping rows (+ legacy projection)
 *   POST /api/org/sso/test                     config + OIDC discovery dry-run, persisted
 *   POST /api/org/sso/enforce                  step-up `org:sso`; server re-checks all gates
 *   POST /api/org/sso/suspend                  step-up `org:sso`; back to grace
 *
 * State lives in `district_settings.sso_config.org` — a sub-object this
 * module owns entirely. Connection fields (issuer/clientId/secret/discovery
 * URL) are NOT duplicated there: they read/write the same top-level
 * `sso_config` / `sso_config.oidc` fields the runtime SAML/OIDC login paths
 * consume, so the console can never show a config the login path ignores.
 * Secrets are never stored under `org` — the client secret goes through the
 * same encryptSecret envelope PUT /api/district/sso uses.
 *
 * The enforcement state machine is made real by `orgSsoBlocksPasswordLogin`,
 * which routes/auth.ts district-login consults before honouring a password.
 */
import { FastifyInstance } from "fastify";
import { eq, and, desc, like, count, inArray } from "drizzle-orm";
import crypto from "crypto";
import { resolveTxt } from "node:dns/promises";
import { users, districtSettings, districtActivityLog, appendAudit } from "@aivo/db";
import { verifyJWT, encryptSecret, type StepUpJWT } from "@aivo/security";
import { requireDistrictAdmin } from "../hooks/require-district-admin.js";
import { checkAndConsumeJti } from "../services/step-up.js";
import { discoverOidc, discoveryUrlFor } from "../services/oidc-rp.js";
import { decryptSsoConfig, type StoredSsoConfig } from "@aivo/sso";

// ---------------------------------------------------------------------------
// Stored shape of sso_config.org (owned by this module; secrets never live
// here) + pure normalization/decision helpers, exported so tests and the
// auth-route login gate share the exact same logic.
// ---------------------------------------------------------------------------

export type OrgSsoStatus = "off" | "testing" | "grace" | "enforced";

export interface OrgSsoDomain {
  domain: string;
  txtToken: string;
  verified: boolean;
  verifiedAt: string | null;
}

export interface OrgSsoEnforcement {
  status: OrgSsoStatus;
  since: string | null;
  graceDays: number;
  reason: string | null;
}

export interface OrgSsoMappingRow {
  claim: string;
  field: string;
  required: boolean;
}

export interface OrgSsoMappings {
  rows: OrgSsoMappingRow[];
  defaultRole: string;
  unmappedPolicy: "reject" | "default";
}

export interface OrgSsoLastTest {
  passed: boolean;
  at: string;
  claims: { name: string; value: string }[];
  mappedRole: string | null;
  mappedSchool: string | null;
  failures: { claim: string; message: string }[];
}

export interface OrgSsoSection {
  domains: OrgSsoDomain[];
  enforcement: OrgSsoEnforcement;
  mappings: OrgSsoMappings;
  lastTest: OrgSsoLastTest | null;
  breakGlass: string[];
}

const ORG_SSO_STATUSES: readonly OrgSsoStatus[] = ["off", "testing", "grace", "enforced"];

/**
 * Coerce whatever is stored under sso_config.org into a fully-shaped
 * section. Unknown/malformed values fall back to the fail-safe default
 * (status "off", empty lists) rather than throwing — a corrupted jsonb
 * must never brick the console or the login path.
 */
export function normalizeOrgSso(raw: unknown): OrgSsoSection {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const domains: OrgSsoDomain[] = Array.isArray(o.domains)
    ? (o.domains as unknown[])
        .filter((d): d is Record<string, unknown> => !!d && typeof d === "object")
        .filter((d) => typeof d.domain === "string" && d.domain.length > 0)
        .map((d) => ({
          domain: String(d.domain).toLowerCase(),
          txtToken: typeof d.txtToken === "string" ? d.txtToken : "",
          verified: d.verified === true,
          verifiedAt: typeof d.verifiedAt === "string" ? d.verifiedAt : null,
        }))
    : [];

  const e = (o.enforcement && typeof o.enforcement === "object" ? o.enforcement : {}) as Record<
    string,
    unknown
  >;
  const enforcement: OrgSsoEnforcement = {
    status: ORG_SSO_STATUSES.includes(e.status as OrgSsoStatus)
      ? (e.status as OrgSsoStatus)
      : "off",
    since: typeof e.since === "string" ? e.since : null,
    graceDays:
      typeof e.graceDays === "number" && Number.isFinite(e.graceDays) && e.graceDays >= 0
        ? Math.floor(e.graceDays)
        : 0,
    reason: typeof e.reason === "string" && e.reason ? e.reason : null,
  };

  const m = (o.mappings && typeof o.mappings === "object" ? o.mappings : {}) as Record<
    string,
    unknown
  >;
  const mappings: OrgSsoMappings = {
    rows: Array.isArray(m.rows)
      ? (m.rows as unknown[])
          .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
          .filter((r) => typeof r.field === "string" && r.field.length > 0)
          .map((r) => ({
            claim: typeof r.claim === "string" ? r.claim : "",
            field: String(r.field),
            required: r.required === true,
          }))
      : [],
    defaultRole:
      typeof m.defaultRole === "string" && m.defaultRole ? m.defaultRole : "TEACHER",
    unmappedPolicy: m.unmappedPolicy === "reject" ? "reject" : "default",
  };

  const t = (o.lastTest && typeof o.lastTest === "object" ? o.lastTest : null) as Record<
    string,
    unknown
  > | null;
  const lastTest: OrgSsoLastTest | null =
    t && typeof t.at === "string"
      ? {
          passed: t.passed === true,
          at: t.at,
          claims: Array.isArray(t.claims)
            ? (t.claims as unknown[])
                .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
                .map((c) => ({ name: String(c.name ?? ""), value: String(c.value ?? "") }))
            : [],
          mappedRole: typeof t.mappedRole === "string" ? t.mappedRole : null,
          mappedSchool: typeof t.mappedSchool === "string" ? t.mappedSchool : null,
          failures: Array.isArray(t.failures)
            ? (t.failures as unknown[])
                .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
                .map((f) => ({ claim: String(f.claim ?? ""), message: String(f.message ?? "") }))
            : [],
        }
      : null;

  const breakGlass = Array.isArray(o.breakGlass)
    ? (o.breakGlass as unknown[])
        .filter((x): x is string => typeof x === "string" && x.includes("@"))
        .map((x) => x.toLowerCase().trim())
    : [];

  return { domains, enforcement, mappings, lastTest, breakGlass };
}

/**
 * The login-path decision: password login is blocked only when enforcement
 * is `enforced` AND the email is not a break-glass account. `grace`,
 * `testing`, and `off` never block — the state machine's whole point is
 * that only the final state locks the door.
 */
export function orgSsoBlocksPasswordLogin(
  ssoConfig: unknown,
  email: string | null | undefined,
): boolean {
  const cfg = (ssoConfig && typeof ssoConfig === "object" ? ssoConfig : {}) as Record<
    string,
    unknown
  >;
  const org = normalizeOrgSso(cfg.org);
  if (org.enforcement.status !== "enforced") return false;
  const e = (email || "").toLowerCase().trim();
  return !org.breakGlass.includes(e);
}

/** RFC-1035-shaped hostname with at least one dot and an alpha TLD. */
export function isValidSsoDomain(domain: string): boolean {
  if (typeof domain !== "string") return false;
  const d = domain.toLowerCase().trim();
  if (d.length < 4 || d.length > 253) return false;
  return /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d);
}

/**
 * `resolveTxt` returns each TXT record as chunked strings; providers split
 * long values, so match against the joined chunks.
 */
export function txtRecordsContainToken(records: string[][], token: string): boolean {
  return records.some((chunks) => chunks.join("").includes(token));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Server-side enforcement gates — the client renders the same three, but
 * this evaluation is the one that counts. `breakGlassMfaOk` is db-derived
 * by the caller (≥1 break-glass email whose user row has MFA enabled).
 */
export function evaluateEnforcementGates(
  org: OrgSsoSection,
  breakGlassMfaOk: boolean,
  now: number = Date.now(),
): { domain: boolean; test: boolean; breakGlass: boolean } {
  const testAt = org.lastTest ? Date.parse(org.lastTest.at) : NaN;
  return {
    domain: org.domains.some((d) => d.verified),
    test:
      !!org.lastTest?.passed && Number.isFinite(testAt) && now - testAt < DAY_MS && now >= testAt,
    breakGlass: breakGlassMfaOk,
  };
}

/**
 * Grade a dry-run: discovery reachability + mapping completeness. A full
 * IdP round-trip (real test sign-in) needs a live IdP session; grading
 * config + live discovery is the honest automatable subset, and the result
 * says exactly which part failed rather than pretending a login happened.
 */
export function gradeOrgSsoTest(
  discovery: { ok: boolean; error?: string | null; advertisedClaims?: string[] },
  mappings: OrgSsoMappings,
  at: string,
): OrgSsoLastTest {
  const failures: { claim: string; message: string }[] = [];
  if (!discovery.ok) {
    failures.push({
      claim: "discovery",
      message: discovery.error || "OIDC discovery failed",
    });
  }
  for (const row of mappings.rows) {
    if (row.required && !row.claim.trim()) {
      failures.push({
        claim: row.field,
        message: `Required mapping for "${row.field}" has no source claim`,
      });
    }
  }
  return {
    passed: failures.length === 0,
    at,
    claims: (discovery.advertisedClaims ?? []).map((name) => ({
      name,
      value: "advertised by discovery",
    })),
    mappedRole: mappings.defaultRole || null,
    mappedSchool: null,
    failures,
  };
}

// ---------------------------------------------------------------------------
// Route plumbing
// ---------------------------------------------------------------------------

/** Roles whose password logins an enforcement flip affects. */
const AFFECTED_STAFF_ROLES = ["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "SPED_LEAD"] as const;

/**
 * Parse the stored IdP signing certificate into the console's
 * { subject, expiresAt, daysLeft } row using Node's built-in X509Certificate.
 * SAML metadata often carries the cert as bare base64, so a missing PEM
 * wrapper is added before parsing. Anything undecryptable/unparseable returns
 * [] — the console's honest "no certificate metadata" state — never a guess.
 */
export function parseIdpCertificates(
  pemOrBase64: string | null | undefined,
  now: Date = new Date(),
): { subject: string; expiresAt: string; daysLeft: number }[] {
  if (!pemOrBase64 || !pemOrBase64.trim()) return [];
  try {
    const raw = pemOrBase64.trim();
    const pem = raw.includes("BEGIN CERTIFICATE")
      ? raw
      : `-----BEGIN CERTIFICATE-----\n${raw.replace(/\s+/g, "").replace(/(.{64})/g, "$1\n").trim()}\n-----END CERTIFICATE-----`;
    const cert = new crypto.X509Certificate(pem);
    const expires = new Date(cert.validTo);
    if (Number.isNaN(expires.getTime())) return [];
    // The full DN is newline-separated; the CN alone is what an admin scans for.
    const cn = cert.subject
      .split("\n")
      .map((part) => part.trim())
      .find((part) => part.startsWith("CN="));
    return [
      {
        subject: cn ?? cert.subject.split("\n")[0] ?? "certificate",
        expiresAt: expires.toISOString(),
        daysLeft: Math.floor((expires.getTime() - now.getTime()) / 86_400_000),
      },
    ];
  } catch {
    return [];
  }
}

/**
 * Certificate rows for the stored config: decrypt with the SAME @aivo/sso
 * envelope the SAML runtime uses, then parse. Decryption failure (missing key
 * env, tampered envelope) degrades to [] like parse failure does.
 */
function certificatesOf(stored: StoredSsoConfig): ReturnType<typeof parseIdpCertificates> {
  if (!stored?.idpCertEnvelope) return [];
  try {
    return parseIdpCertificates(decryptSsoConfig(stored).idpCert);
  } catch {
    return [];
  }
}

/** Mirrors routes/sso.ts publicBaseUrl so entityId/acsUrl here always match
 *  the SP metadata that route actually serves. */
function publicBaseUrl(req: any): string {
  const fromEnv = process.env.IDENTITY_PUBLIC_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0] || "https";
  const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
  return `${proto}://${host}`;
}

// Same passthrough style as routes/schemas.ts — the payloads are composed
// jsonb, so per-field response schemas would just be drift risk.
const passthroughObject = { type: "object", additionalProperties: true } as const;
const errorResponse = {
  type: "object",
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

function orgSsoSchema(operationId: string, summary: string) {
  return {
    tags: ["Identity"],
    operationId,
    summary,
    response: { 200: passthroughObject, 400: errorResponse },
  } as const;
}

async function logActivity(
  db: any,
  tenantId: string,
  action: string,
  actorId: string,
  actorName: string,
  resourceType: string,
  resourceId?: string,
  details?: any,
) {
  // Same chained ledger the district console uses — the org SSO history
  // panel reads these rows back, so every mutation must land here.
  await appendAudit(db, "district_activity_log", districtActivityLog, {
    tenantId,
    action,
    actorId,
    actorName: actorName ?? null,
    onBehalfOfId: null,
    resourceType,
    resourceId: resourceId ?? null,
    details: details ?? null,
  });
}

async function loadSettingsRow(db: any, tenantId: string) {
  const [row] = await db
    .select()
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  return row ?? null;
}

async function saveSsoConfig(db: any, tenantId: string, existed: boolean, ssoConfig: any) {
  if (existed) {
    await db
      .update(districtSettings)
      .set({ ssoConfig, updatedAt: new Date() })
      .where(eq(districtSettings.tenantId, tenantId));
  } else {
    await db.insert(districtSettings).values({ tenantId, ssoConfig });
  }
}

/**
 * `org:sso` step-up proof for enforce/suspend. Token comes from the body
 * (the console sends it there) or the x-step-up-token header. Unlike
 * requireStepUp this is NOT flag-gated: flipping enforcement locks every
 * password login in the tenant, so the re-auth proof is unconditional.
 */
async function orgSsoStepUpSatisfied(req: any): Promise<boolean> {
  const fromBody = (req.body as any)?.stepUpToken;
  const token =
    (typeof fromBody === "string" && fromBody) ||
    ((req.headers["x-step-up-token"] || "") as string);
  if (!token) return false;
  let claims: StepUpJWT;
  try {
    claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
  } catch {
    return false;
  }
  // Round 9: explicit token family, namespaced context equality against
  // the caller's verified bearer (tenant compared `?? null`), and the
  // stable login-session binding.
  const bound =
    claims.purpose === "step-up" &&
    claims.token_use === "step_up" &&
    claims.scope === "org:sso" &&
    claims.sub === req.user?.sub &&
    !!claims.stepUpCtx &&
    (claims.stepUpCtx.tenantId ?? null) === (req.user?.tenantId ?? null) &&
    claims.stepUpCtx.role === req.user?.role &&
    !!claims.sid &&
    claims.sid === req.user?.sid &&
    !!claims.jti;
  if (!bound) return false;
  // Single-use (round 9 verification fold-back): consume the jti in the
  // durable fleet-wide ledger so one org:sso grant authorizes at most ONE
  // enforce/suspend — these flip every password login in the tenant, so a
  // replayable grant was the highest-value reuse in the fleet. A conflict
  // (already consumed anywhere) refuses.
  if (await checkAndConsumeJti(claims.jti!, claims.sub)) return false;
  return true;
}

export async function registerOrgSsoRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  // requireDistrictAdmin is wired at preValidation (not preHandler): the
  // /api/org/* prefix has no tenant-scope onRequest hook, and preHandler
  // would let body-schema 400s outrank auth 401s for unauthenticated calls.

  app.get(
    "/api/org/sso",
    { schema: orgSsoSchema("getOrgSso", "GET /api/org/sso"), preValidation: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const settings = await loadSettingsRow(db, tid);
      const stored = (settings?.ssoConfig || {}) as any;
      const oidc = (stored.oidc || {}) as any;
      const org = normalizeOrgSso(stored.org);

      // Protocol/issuer/clientId/metadataUrl come from the SAME fields the
      // runtime login paths read (sso_config / sso_config.oidc) — never a
      // console-only copy that could drift.
      const oidcConfigured = !!(oidc.enabled || oidc.issuer || oidc.clientId);
      const samlConfigured = !!(stored.enabled || stored.entryPoint);
      const protocol: "oidc" | "saml" = oidcConfigured || !samlConfigured ? "oidc" : "saml";
      const issuer = protocol === "oidc" ? oidc.issuer || "" : stored.issuer || "";
      const metadataUrl =
        protocol === "oidc" && oidc.issuer
          ? discoveryUrlFor({ issuer: oidc.issuer, discoveryUrl: oidc.discoveryUrl })
          : oidc.discoveryUrl || "";

      // SP identifiers derived exactly like routes/sso.ts buildSaml does.
      const base = publicBaseUrl(req);
      const slug = encodeURIComponent(tid);
      const entityId = stored.issuer || `aivo:sp:${tid}`;
      const acsUrl = `${base}/api/sso/saml/${slug}/acs`;

      // Break-glass MFA status from the real user rows (tenant-scoped).
      let breakGlass: { email: string; mfa: boolean }[] = [];
      if (org.breakGlass.length > 0) {
        const rows = await db
          .select({ email: users.email, mfaEnabled: users.mfaEnabled })
          .from(users)
          .where(and(eq(users.tenantId, tid), inArray(users.email, org.breakGlass)));
        const byEmail = new Map(
          rows.map((r: any) => [String(r.email || "").toLowerCase(), r.mfaEnabled === true]),
        );
        breakGlass = org.breakGlass.map((email) => ({
          email,
          mfa: byEmail.get(email) === true,
        }));
      }

      const [staffRow] = await db
        .select({ count: count() })
        .from(users)
        .where(and(eq(users.tenantId, tid), inArray(users.role, [...AFFECTED_STAFF_ROLES])));

      const historyRows = await db
        .select()
        .from(districtActivityLog)
        .where(
          and(eq(districtActivityLog.tenantId, tid), like(districtActivityLog.action, "sso.%")),
        )
        .orderBy(desc(districtActivityLog.createdAt))
        .limit(50);

      return {
        status: org.enforcement.status,
        statusSince: org.enforcement.since,
        protocol,
        issuer,
        clientId: oidc.clientId || "",
        clientSecretSet: !!oidc.clientSecretEnvelope,
        metadataUrl,
        entityId,
        acsUrl,
        // Real X.509 metadata from the stored IdP signing cert; anything
        // undecryptable/unparseable yields [] — never a fabricated expiry.
        certificates: certificatesOf(stored),
        domains: org.domains.map((d) => ({
          domain: d.domain,
          verified: d.verified,
          txtRecord: d.txtToken,
        })),
        mappings: org.mappings.rows,
        defaultRole: org.mappings.defaultRole,
        unmappedPolicy: org.mappings.unmappedPolicy,
        lastTest: org.lastTest,
        breakGlass,
        affectedStaff: Number(staffRow?.count ?? 0),
        history: historyRows.map((r: any) => ({
          at: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
          actor: r.actorName || r.actorId,
          action: r.action,
          diff: JSON.stringify(r.details ?? {}),
        })),
      };
    },
  );

  app.put(
    "/api/org/sso/config",
    {
      schema: {
        ...orgSsoSchema("updateOrgSsoConfig", "PUT /api/org/sso/config"),
        body: passthroughObject,
      },
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const body = (req.body || {}) as {
        protocol?: string;
        issuer?: string;
        clientId?: string;
        clientSecret?: string;
        metadataUrl?: string;
        entityId?: string;
        breakGlass?: unknown;
      };
      if (body.protocol !== "oidc" && body.protocol !== "saml") {
        return reply.status(400).send({ error: "protocol must be 'oidc' or 'saml'" });
      }

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);

      if (body.protocol === "oidc") {
        // Merge onto sso_config.oidc — the exact object routes/oidc-rp.ts
        // reads at login. Client secret is write-only: encrypted into the
        // same envelope PUT /api/district/sso uses, prior envelope kept
        // when no replacement is supplied, plaintext never persisted.
        const prior = (stored.oidc || {}) as any;
        const next: any = { ...prior };
        if (typeof body.issuer === "string" && body.issuer.trim())
          next.issuer = body.issuer.trim();
        if (typeof body.clientId === "string" && body.clientId.trim())
          next.clientId = body.clientId.trim();
        if (typeof body.metadataUrl === "string" && body.metadataUrl.trim())
          next.discoveryUrl = body.metadataUrl.trim();
        if (typeof body.clientSecret === "string" && body.clientSecret.trim()) {
          next.clientSecretEnvelope = encryptSecret(body.clientSecret.trim());
        }
        next.enabled = prior.enabled ?? false;
        stored.oidc = next;
      } else {
        // SAML: the SP entityID is sso_config.issuer (buildSaml's issuer);
        // entry-point/cert management stays on PUT /api/district/sso where
        // the envelope encryption for the cert material lives.
        const spEntityId = body.entityId ?? body.issuer;
        if (typeof spEntityId === "string" && spEntityId.trim()) {
          stored.issuer = spEntityId.trim();
        }
      }

      // Optional break-glass roster (validated emails, lowercased). Not in
      // the strict client type yet, but the gate needs a way to be set.
      if (body.breakGlass !== undefined) {
        if (
          !Array.isArray(body.breakGlass) ||
          body.breakGlass.some((x) => typeof x !== "string" || !x.includes("@"))
        ) {
          return reply.status(400).send({ error: "breakGlass must be an array of emails" });
        }
        org.breakGlass = (body.breakGlass as string[]).map((x) => x.toLowerCase().trim());
      }

      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.org_config_updated",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        {
          protocol: body.protocol,
          issuer: body.issuer ?? null,
          clientId: body.clientId ?? null,
          clientSecretSet: !!(typeof body.clientSecret === "string" && body.clientSecret.trim()),
          metadataUrl: body.metadataUrl ?? null,
          breakGlassCount: org.breakGlass.length,
        },
      );
      return { ok: true };
    },
  );

  app.post(
    "/api/org/sso/domains",
    {
      schema: {
        ...orgSsoSchema("addOrgSsoDomain", "POST /api/org/sso/domains"),
        body: {
          type: "object",
          required: ["domain"],
          properties: { domain: { type: "string" } },
        },
      },
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const domain = String((req.body as any)?.domain || "")
        .toLowerCase()
        .trim();
      if (!isValidSsoDomain(domain)) {
        return reply.status(400).send({ error: "Invalid domain name" });
      }

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);
      if (org.domains.some((d) => d.domain === domain)) {
        return reply.status(409).send({ error: "Domain already added" });
      }

      const entry: OrgSsoDomain = {
        domain,
        txtToken: `aivo-sso-verify=${crypto.randomBytes(16).toString("hex")}`,
        verified: false,
        verifiedAt: null,
      };
      org.domains.push(entry);
      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.domain_added",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_domain",
        domain,
        { domain },
      );
      return { domain: entry.domain, verified: false, txtRecord: entry.txtToken };
    },
  );

  app.post(
    "/api/org/sso/domains/:domain/verify",
    {
      schema: orgSsoSchema("verifyOrgSsoDomain", "POST /api/org/sso/domains/:domain/verify"),
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const domain = String((req.params as any).domain || "")
        .toLowerCase()
        .trim();

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);
      const entry = org.domains.find((d) => d.domain === domain);
      if (!entry) return reply.status(404).send({ error: "Domain not found" });
      if (entry.verified) return { verified: true };

      // A DNS failure (NXDOMAIN, timeout, no TXT records) is a normal,
      // retryable state while the admin propagates the record — report
      // { verified: false } honestly, never a 500.
      let records: string[][] = [];
      try {
        records = await resolveTxt(domain);
      } catch {
        return { verified: false };
      }
      if (!txtRecordsContainToken(records, entry.txtToken)) {
        return { verified: false };
      }

      entry.verified = true;
      entry.verifiedAt = new Date().toISOString();
      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.domain_verified",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_domain",
        domain,
        { domain },
      );
      return { verified: true };
    },
  );

  app.put(
    "/api/org/sso/mappings",
    {
      schema: {
        ...orgSsoSchema("updateOrgSsoMappings", "PUT /api/org/sso/mappings"),
        body: passthroughObject,
      },
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const body = (req.body || {}) as {
        mappings?: unknown;
        defaultRole?: unknown;
        unmappedPolicy?: unknown;
      };
      if (
        !Array.isArray(body.mappings) ||
        body.mappings.some(
          (r: any) =>
            !r ||
            typeof r !== "object" ||
            typeof r.claim !== "string" ||
            typeof r.field !== "string" ||
            !r.field.trim() ||
            typeof r.required !== "boolean",
        )
      ) {
        return reply
          .status(400)
          .send({ error: "mappings must be rows of { claim, field, required }" });
      }
      if (typeof body.defaultRole !== "string" || !body.defaultRole.trim()) {
        return reply.status(400).send({ error: "defaultRole is required" });
      }
      if (body.unmappedPolicy !== "reject" && body.unmappedPolicy !== "default") {
        return reply
          .status(400)
          .send({ error: "unmappedPolicy must be 'reject' or 'default'" });
      }

      const rows: OrgSsoMappingRow[] = (body.mappings as any[]).map((r) => ({
        claim: r.claim.trim(),
        field: r.field.trim(),
        required: r.required,
      }));
      const defaultRole = body.defaultRole.trim();

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);
      org.mappings = { rows, defaultRole, unmappedPolicy: body.unmappedPolicy };

      // Project the role mapping back onto the legacy fields the runtime
      // SAML (roleAttribute/defaultRole) and OIDC (roleClaim/defaultRole)
      // login paths actually read — the console and the login flow must
      // never disagree about how roles resolve.
      const roleRow = rows.find((r) => r.field === "role" && r.claim);
      if (roleRow) stored.roleAttribute = roleRow.claim;
      stored.defaultRole = defaultRole;
      if (stored.oidc && typeof stored.oidc === "object") {
        if (roleRow) stored.oidc.roleClaim = roleRow.claim;
        stored.oidc.defaultRole = defaultRole;
      }

      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.mappings_updated",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        { rows: rows.length, defaultRole, unmappedPolicy: body.unmappedPolicy },
      );
      return { ok: true };
    },
  );

  app.post(
    "/api/org/sso/test",
    {
      schema: orgSsoSchema("runOrgSsoTest", "POST /api/org/sso/test"),
      preValidation: requireDistrictAdmin,
    },
    async (req: any) => {
      const tid = req.tenantId;
      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const oidc = (stored.oidc || {}) as any;
      const org = normalizeOrgSso(stored.org);

      // Live OIDC discovery dry-run — the same probe POST
      // /api/district/sso/oidc/test performs — graded together with the
      // mapping rows. See gradeOrgSsoTest for why this (and not a fake
      // "test login") is what gets persisted.
      let discovery: { ok: boolean; error?: string | null; advertisedClaims?: string[] };
      if (!oidc.issuer && !oidc.discoveryUrl) {
        discovery = { ok: false, error: "No OIDC issuer configured" };
      } else {
        try {
          const doc = await discoverOidc({
            issuer: oidc.issuer || "",
            discoveryUrl: oidc.discoveryUrl,
          });
          const advertised = Array.isArray((doc as any).claims_supported)
            ? ((doc as any).claims_supported as unknown[]).filter(
                (c): c is string => typeof c === "string",
              )
            : [];
          discovery = { ok: true, advertisedClaims: advertised };
        } catch (err: any) {
          discovery = { ok: false, error: String(err?.message ?? err) };
        }
      }

      const result = gradeOrgSsoTest(discovery, org.mappings, new Date().toISOString());
      org.lastTest = result;
      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.test_run",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        { passed: result.passed, failures: result.failures },
      );
      return result;
    },
  );

  app.post(
    "/api/org/sso/enforce",
    {
      schema: {
        ...orgSsoSchema("enforceOrgSso", "POST /api/org/sso/enforce"),
        body: passthroughObject,
      },
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      if (!(await orgSsoStepUpSatisfied(req))) {
        return reply.status(401).send({ error: "step_up_required" });
      }
      const body = (req.body || {}) as {
        when?: unknown;
        graceDays?: unknown;
        reason?: unknown;
      };
      const graceDays = body.graceDays;
      if (typeof graceDays !== "number" || !Number.isInteger(graceDays) || graceDays < 0) {
        return reply.status(400).send({ error: "graceDays must be a non-negative integer" });
      }
      if (typeof body.reason !== "string" || !body.reason.trim()) {
        return reply.status(400).send({ error: "reason is required" });
      }

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);

      // Server-side gate re-check — the client's view of these gates is
      // advisory; a stale console must not be able to lock a tenant out.
      let breakGlassMfaOk = false;
      if (org.breakGlass.length > 0) {
        const rows = await db
          .select({ mfaEnabled: users.mfaEnabled })
          .from(users)
          .where(and(eq(users.tenantId, tid), inArray(users.email, org.breakGlass)));
        breakGlassMfaOk = rows.some((r: any) => r.mfaEnabled === true);
      }
      const gates = evaluateEnforcementGates(org, breakGlassMfaOk);
      if (!gates.domain || !gates.test || !gates.breakGlass) {
        return reply.status(409).send({ error: "gates_not_green", gates });
      }

      org.enforcement = {
        status: graceDays > 0 ? "grace" : "enforced",
        since: new Date().toISOString(),
        graceDays,
        reason: body.reason.trim(),
      };
      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.enforced",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        { status: org.enforcement.status, graceDays, reason: org.enforcement.reason },
      );
      return { ok: true };
    },
  );

  app.post(
    "/api/org/sso/suspend",
    {
      schema: {
        ...orgSsoSchema("suspendOrgSso", "POST /api/org/sso/suspend"),
        body: passthroughObject,
      },
      preValidation: requireDistrictAdmin,
    },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      if (!(await orgSsoStepUpSatisfied(req))) {
        return reply.status(401).send({ error: "step_up_required" });
      }
      const body = (req.body || {}) as { reason?: unknown };
      if (typeof body.reason !== "string" || !body.reason.trim()) {
        return reply.status(400).send({ error: "reason is required" });
      }

      const settings = await loadSettingsRow(db, tid);
      const stored = { ...((settings?.ssoConfig || {}) as any) };
      const org = normalizeOrgSso(stored.org);

      // Suspension drops back to grace (not off): password logins reopen
      // immediately while the SSO config and history stay intact.
      org.enforcement = {
        status: "grace",
        since: new Date().toISOString(),
        graceDays: org.enforcement.graceDays,
        reason: body.reason.trim(),
      };
      stored.org = org;
      await saveSsoConfig(db, tid, !!settings, stored);
      await logActivity(
        db,
        tid,
        "sso.suspended",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        { reason: org.enforcement.reason },
      );
      return { ok: true };
    },
  );
}
