import { FastifyInstance } from "fastify";
import { InMemorySyncQueue, type SyncQueue, type SyncJobType } from "../queue/retry.js";
import { encryptConnectionCredentials, decryptConnectionCredentials } from "../lib/credentials.js";
import { verifyJWT } from "@aivo/security";
import { audited } from "@aivo/audit-client";
import { requireFeature, isFeatureEnabled } from "../lib/feature-gate.js";
import { eq, and, desc, inArray } from "drizzle-orm";
import { integrationConnections, integrationSyncLogs, integrationRosterMappings, integrationWaitlistEntries, studentMatchQueue } from "@aivo/db";
import { resolveStudentMatchQueueItem } from "../instructional/student-matching.js";
import { extractGoogleClassroom } from "../connectors/google_classroom/index.js";
import { extractClever } from "../connectors/clever/index.js";
import { buildClassLinkExport } from "../connectors/classlink/my-roster.js";
import { buildCanvasExport } from "../connectors/canvas/index.js";
import { buildSchoologyExport } from "../connectors/schoology/index.js";
import { buildPowerSchoolExport } from "../connectors/powerschool/index.js";
import { snapshotToNormalizedExport } from "../services/snapshot-export.js";
import { enqueueSisImportJob, type SisImportJobActor } from "../services/sis-import-job.js";
import type { NormalizedRosterExport } from "../services/sis-provider-interface.js";
import { createOAuthTransaction, consumeOAuthTransaction, oauthCallbackUrl } from "../lib/oauth-transactions.js";
import { connectorUrlRejection } from "../lib/outbound-guard.js";
import { GC_COURSEWORK_STUDENTS_SCOPE } from "../instructional/lms-write.js";
import { GC_SCOPES } from "../instructional/google-classroom.js";
import {
  resolveSyncMode,
  resolveTenantSyncFlags,
  type TenantSyncFlags,
} from "../instructional/capabilities.js";
import { expireConnectionNotificationRegistrations } from "../instructional/sync-runner.js";
import { syncClassroomCoTeachersForConnection } from "../instructional/co-teachers.js";
import {
  CleverDistrictGrantError,
  canvasInstanceOrigin,
  canvasOAuthConfig,
  cleverSyncToken,
  resolveCleverDistrictGrant,
  tokenRequestInit,
  type ProviderOAuthConfig,
} from "../lib/provider-oauth.js";
import {
  listConnectorsSchema,
  getConnectorSchema,
  joinWaitlistSchema,
  listWaitlistSchema,
  oauthAuthorizeSchema,
  oauthCallbackSchema,
  connectIntegrationSchema,
  listConnectionsSchema,
  getConnectionSchema,
  disconnectIntegrationSchema,
  triggerSyncSchema,
  listSyncLogsSchema,
  getSyncStatusSchema,
  listRosterMappingsSchema,
} from "./connectors-schemas.js";
import { integrationRouteLog } from "../lib/route-log.js";
import {
  listEffectiveConnectors,
  providerPolicyRejection,
  resolvePublishedProviderPolicy,
  type EffectiveProviderPolicy,
} from "../lib/provider-policy.js";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`integrations-svc: ${name} must be set in production`);
  return devDefault;
}
const APP_URL = requireUrl("APP_URL", "http://localhost:5000");

export const CONNECTORS = [
  {
    id: "google_classroom",
    name: "Google Classroom",
    status: "available",
    category: "lms",
    // Capability truth (ADR 0044): grade passback is NOT implemented for
    // Google Classroom and must not be advertised. Instructional read
    // (courses/topics/classwork/materials/submission state) is real and its
    // per-connection state comes from the capability resolver, not this list.
    description: "Sync rosters, classes, topics, and classwork from Google Classroom.",
    icon: "google_classroom",
    features: ["roster_sync", "class_sync", "teacher_sync", "classwork_read", "material_read", "submission_state_read"],
    authType: "oauth2",
    docsUrl: "https://developers.google.com/classroom",
  },
  {
    id: "clever",
    name: "Clever",
    status: "available",
    category: "sis",
    description: "Automatic roster sync via Clever's secure data platform.",
    icon: "clever",
    features: ["roster_sync", "school_sync", "teacher_sync", "section_sync"],
    authType: "oauth2",
    docsUrl: "https://dev.clever.com",
  },
  {
    id: "classlink",
    name: "ClassLink",
    status: "available",
    category: "sso",
    description: "OneRoster-compatible roster sync and single sign-on via ClassLink.",
    icon: "classlink",
    features: ["roster_sync", "sso", "teacher_sync", "org_sync"],
    authType: "oauth2",
    docsUrl: "https://developer.classlink.com",
  },
  {
    id: "canvas_lms",
    name: "Canvas LMS",
    status: "available",
    category: "lms",
    // Capability truth (ADR 0044): "assignment_sync" implied two-way sync it
    // never had. Canvas supports read-only instructional import (modules,
    // assignments, pages/links, course calendars) with the API-token credential model.
    description:
      "Connect with Instructure Canvas for rosters and read-only classwork and course calendar import.",
    icon: "canvas",
    features: ["roster_sync", "class_sync", "classwork_read", "material_read", "submission_state_read"],
    authType: "api_key",
    docsUrl: "https://canvas.instructure.com/doc/api",
  },
  {
    id: "schoology",
    name: "Schoology",
    status: "available",
    category: "lms",
    description:
      "Roster and class sync via Schoology/PowerSchool Learning, with read-only classwork and course calendar import.",
    icon: "schoology",
    features: ["roster_sync", "class_sync", "teacher_sync", "classwork_read"],
    authType: "oauth2",
    docsUrl: "https://developers.schoology.com",
  },
  {
    id: "powerschool",
    name: "PowerSchool SIS",
    status: "available",
    category: "sis",
    description: "Direct PowerSchool SIS integration for student demographics and rosters.",
    icon: "powerschool",
    features: ["roster_sync", "demographics", "teacher_sync", "section_sync"],
    authType: "api_key",
    docsUrl: "https://support.powerschool.com",
  },
];

/**
 * IX04 capability truth: assignment creation (POST /api/lms/assignments) and
 * grade passback (the lms-passback drain) exist for these three LMS
 * connectors and run ONLY while AIVO_FEATURE_CLASSROOM_SYNC and
 * AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS are both on for the tenant — so the
 * catalog advertises them only then. With either flag off the catalog is
 * read-only.
 */
const LMS_WRITE_CONNECTORS = new Set(["google_classroom", "canvas_lms", "schoology"]);
const LMS_WRITE_FEATURES = ["assignment_create", "grade_passback"] as const;

export function lmsWritesEnabled(
  flags?: Pick<TenantSyncFlags, "classroomSync" | "classroomSyncSubmissions">,
): boolean {
  if (flags) {
    return Boolean(flags.classroomSync && flags.classroomSyncSubmissions);
  }
  return isFeatureEnabled("classroomSync") && isFeatureEnabled("classroomSyncSubmissions");
}

export function connectorCatalog(
  flags?: Pick<TenantSyncFlags, "classroomSync" | "classroomSyncSubmissions">,
): typeof CONNECTORS {
  if (!lmsWritesEnabled(flags)) return CONNECTORS;
  return CONNECTORS.map((c) =>
    LMS_WRITE_CONNECTORS.has(c.id) ? { ...c, features: [...c.features, ...LMS_WRITE_FEATURES] } : c,
  );
}

async function requireAuth(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function requireStudentMatchQueueAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    const role = String(payload.role ?? "").toUpperCase();
    if (!["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(role)) {
      return reply.status(403).send({ error: "forbidden" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export function actorSchoolIds(user: any): string[] {
  const out: string[] = [];
  // identity-svc issues a school admin's assigned schools as
  // `availableSchoolIds` (ADMIN-SCOPE-001), with `schoolId` the primary one.
  // `schoolIds` is read too for older tokens; the primary school is the
  // fallback when neither list is present.
  for (const list of [user?.availableSchoolIds, user?.schoolIds]) {
    if (!Array.isArray(list)) continue;
    for (const s of list) {
      if (typeof s === "string" && s.trim() && !out.includes(s.trim())) out.push(s.trim());
    }
  }
  if (typeof user?.schoolId === "string" && user.schoolId.trim() && !out.includes(user.schoolId.trim())) {
    out.push(user.schoolId.trim());
  }
  return out;
}

async function requireAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (!["PLATFORM_ADMIN", "DISTRICT_ADMIN"].includes(payload.role as string)) {
      return reply.status(403).send({ error: "Admin access required" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

function assertTenantAccess(user: any, targetTenantId: string): boolean {
  if (user.role === "PLATFORM_ADMIN") return true;
  return user.tenantId === targetTenantId;
}

async function assertConnectionAccess(db: any, user: any, connectionId: string) {
  const [connection] = await db
    .select()
    .from(integrationConnections)
    .where(eq(integrationConnections.id, connectionId))
    .limit(1);
  if (!connection) return null;
  if (!assertTenantAccess(user, connection.tenantId)) return null;
  return connection;
}

const DEFAULT_EXTRA_AUTH_PARAMS: Record<string, string> = { access_type: "offline", prompt: "consent" };

export interface OAuthConfigContext {
  config?: unknown;
  creds?: unknown;
  syncFlags?: TenantSyncFlags;
  providerPolicy?: EffectiveProviderPolicy | null;
  syncMode?: string;
}

export function buildGoogleClassroomOAuthScopes(context?: OAuthConfigContext): string[] {
  const scopes = new Set<string>([
    GC_SCOPES.coursesRead,
    "https://www.googleapis.com/auth/classroom.rosters.readonly",
    "https://www.googleapis.com/auth/classroom.profile.emails",
    "https://www.googleapis.com/auth/classroom.profile.photos",
  ]);
  const syncFlags = context?.syncFlags;
  if (!syncFlags?.classroomSync) {
    return [...scopes];
  }

  // Read-only Classroom Sync pilot scopes (D20 N8: unused announcements.readonly removed).
  scopes.add(GC_SCOPES.courseworkStudentsRead);
  scopes.add(GC_SCOPES.courseworkMaterialsRead);
  scopes.add(GC_SCOPES.submissionsStudentsRead);
  scopes.add(GC_SCOPES.topicsRead);

  const effectiveSyncMode =
    context?.syncMode === "roster" ||
    context?.syncMode === "classwork" ||
    context?.syncMode === "classwork_submissions"
      ? context.syncMode
      : resolveSyncMode((context?.config ?? null) as Record<string, unknown> | null);

  const policyAllowsWrite = Boolean(
    context?.providerPolicy?.allowed &&
      context.providerPolicy.capabilities.includes("SUBMISSION_WRITE"),
  );
  if (
    syncFlags.classroomSyncSubmissions &&
    effectiveSyncMode === "classwork_submissions" &&
    policyAllowsWrite
  ) {
    scopes.add(GC_COURSEWORK_STUDENTS_SCOPE);
  }

  if (syncFlags.classroomSyncNotifications) {
    scopes.add(GC_SCOPES.pushNotifications);
  }

  return [...scopes];
}

/**
 * OAuth config for a connector. Canvas is per connection (district instance +
 * district-issued Developer Key), so it needs the connection's config and
 * decrypted credentials; Google Classroom scopes depend on the tenant's
 * effective Classroom Sync flags, syncMode, and published provider policy.
 */
/**
 * D20 N6: boolean-only credential configuration posture per provider.
 * Checks only whether env values are non-empty; never returns secret values.
 */
export function getProviderCredentialPosture(env: NodeJS.ProcessEnv = process.env) {
  return {
    clever: {
      configured: Boolean(env.CLEVER_CLIENT_ID?.trim() && env.CLEVER_CLIENT_SECRET?.trim()),
      credentialModel: "platform_oauth" as const,
    },
    google_classroom: {
      configured: Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()),
      credentialModel: "platform_oauth" as const,
    },
    classlink: {
      configured: Boolean(env.CLASSLINK_CLIENT_ID?.trim() && env.CLASSLINK_CLIENT_SECRET?.trim()),
      credentialModel: "platform_oauth" as const,
    },
    canvas: {
      configured: true,
      credentialModel: "per_district" as const,
    },
    canva: {
      configured: Boolean(env.CANVA_CLIENT_ID?.trim() && env.CANVA_CLIENT_SECRET?.trim()),
      credentialModel: "platform_oauth" as const,
    },
  };
}

function getOAuthConfig(
  connectorId: string,
  connection?: OAuthConfigContext,
): ProviderOAuthConfig | null {
  if (connectorId === "canvas_lms") {
    const canvas = canvasOAuthConfig(connection?.config, connection?.creds);
    return canvas ? { ...canvas, extraAuthParams: {} } : null;
  }
  const configs: Record<string, ProviderOAuthConfig> = {
    google_classroom: {
      authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      scopes: buildGoogleClassroomOAuthScopes(connection),
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    },
    clever: {
      authUrl: "https://clever.com/oauth/authorize",
      tokenUrl: "https://clever.com/oauth/tokens",
      scopes: [],
      clientId: process.env.CLEVER_CLIENT_ID || "",
      clientSecret: process.env.CLEVER_CLIENT_SECRET || "",
      apiBase: "https://api.clever.com/v3.0",
      // Clever's token endpoint authenticates the app with HTTP Basic.
      tokenAuth: "basic",
    },
    classlink: {
      authUrl: "https://launchpad.classlink.com/oauth2/v2/auth",
      tokenUrl: "https://launchpad.classlink.com/oauth2/v2/token",
      scopes: ["oneroster", "profile"],
      clientId: process.env.CLASSLINK_CLIENT_ID || "",
      clientSecret: process.env.CLASSLINK_CLIENT_SECRET || "",
      apiBase: "https://nodeapi.classlink.com",
    },
    // Schoology. Endpoints are env-overridable because a Schoology app's OAuth2
    // authorize/token URLs are provisioned per developer account; the defaults
    // are Schoology's documented OAuth2 endpoints. The rest of the flow (PKCE +
    // state via oauth-transactions, encrypted credential storage, refresh) is
    // the same machinery every other oauth2 connector uses.
    schoology: {
      authUrl: process.env.SCHOOLOGY_AUTH_URL || "https://app.schoology.com/oauth2/authorize",
      tokenUrl: process.env.SCHOOLOGY_TOKEN_URL || "https://app.schoology.com/oauth2/token",
      scopes: [],
      clientId: process.env.SCHOOLOGY_CLIENT_ID || "",
      clientSecret: process.env.SCHOOLOGY_CLIENT_SECRET || "",
      apiBase: process.env.SCHOOLOGY_API_BASE || "https://api.schoology.com/v1",
    },
  };
  return configs[connectorId] || null;
}

/**
 * Refresh an OAuth2 access token via the provider's refresh grant when the
 * stored credential is missing an access token or is within REFRESH_SKEW_MS of
 * expiry. Returns the (possibly refreshed) credential object. Non-destructive on
 * failure — the caller keeps using the existing token and the provider's own
 * 401 handling takes over. This is shared by every oauth2 connector; before this
 * there was NO refresh path anywhere, so long-lived syncs failed once the
 * initial access token expired.
 */
const REFRESH_SKEW_MS = 5 * 60 * 1000;
export async function refreshOAuthCredsIfNeeded(
  connectorId: string,
  creds: any,
  opts: { now?: number; fetchImpl?: typeof fetch; connectionConfig?: unknown } = {},
): Promise<{ creds: any; refreshed: boolean }> {
  const now = opts.now ?? Date.now();
  const doFetch = opts.fetchImpl ?? fetch;
  const refreshToken = creds?.refreshToken;
  if (!refreshToken) return { creds, refreshed: false };

  const expiresAt = creds?.expiresAt ? Date.parse(creds.expiresAt) : NaN;
  const hasAccess = typeof creds?.accessToken === "string" && creds.accessToken.length > 0;
  const nearExpiry = Number.isFinite(expiresAt) && expiresAt - now <= REFRESH_SKEW_MS;
  if (hasAccess && !nearExpiry) return { creds, refreshed: false };

  const config = getOAuthConfig(connectorId, { config: opts.connectionConfig, creds });
  if (!config?.tokenUrl || !config.clientId) return { creds, refreshed: false };

  try {
    const res = await doFetch(
      config.tokenUrl,
      tokenRequestInit(config, { grant_type: "refresh_token", refresh_token: refreshToken }) as any,
    );
    if (!res.ok) return { creds, refreshed: false };
    const tokens = (await res.json()) as any;
    if (typeof tokens.access_token !== "string" || !tokens.access_token) {
      return { creds, refreshed: false };
    }
    return {
      creds: {
        ...creds,
        accessToken: tokens.access_token,
        // A rotated refresh token replaces the old one; otherwise keep it.
        refreshToken: tokens.refresh_token || refreshToken,
        expiresAt: tokens.expires_in
          ? new Date(now + Number(tokens.expires_in) * 1000).toISOString()
          : creds.expiresAt ?? null,
        tokenType: tokens.token_type ?? creds.tokenType,
      },
      refreshed: true,
    };
  } catch {
    return { creds, refreshed: false };
  }
}

function buildAuthorizationUrl(
  config: ProviderOAuthConfig,
  redirectUri: string,
  transaction: { state: string; codeChallenge: string },
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    state: transaction.state,
    code_challenge: transaction.codeChallenge,
    code_challenge_method: "S256",
    ...(config.extraAuthParams ?? DEFAULT_EXTRA_AUTH_PARAMS),
  });
  if (config.scopes.length > 0) params.set("scope", config.scopes.join(" "));
  return `${config.authUrl}?${params.toString()}`;
}

async function optionalAuth(req: any): Promise<any | null> {
  const auth = req.headers?.authorization;
  if (!auth?.startsWith("Bearer ")) return null;
  try {
    return await verifyJWT(auth.slice(7));
  } catch {
    return null;
  }
}

export function registerConnectorRoutes(app: FastifyInstance, db: any, queue: SyncQueue | null = null) {
  /**
   * Canvas OAuth2 (district Developer Key). Stores the instance + encrypted
   * client credentials on a `pending` connection, then returns the
   * per-instance authorization URL; the shared callback completes the grant.
   */
  async function startCanvasOAuth(
    request: any,
    reply: any,
    input: {
      tenantId: string;
      connectorId: string;
      credentials: any;
      connConfig: any;
      clientConnectionId?: unknown;
      connector: { name: string; category: string };
      approvedOrigins?: string[];
    },
  ) {
    const user = request.user;
    const clientId = typeof input.credentials?.clientId === "string" ? input.credentials.clientId.trim() : "";
    const clientSecret =
      typeof input.credentials?.clientSecret === "string" ? input.credentials.clientSecret.trim() : "";
    const origin = canvasInstanceOrigin(input.connConfig?.canvasUrl);
    if (!clientId || clientSecret.length < 8) {
      return reply.code(400).send({ error: "Canvas Developer Key client id and secret are required" });
    }
    if (!origin) {
      return reply.code(400).send({ error: "A valid HTTPS Canvas instance URL is required" });
    }
    const rejection = await connectorUrlRejection(origin);
    if (rejection) {
      return reply
        .code(400)
        .send({ error: "The Canvas instance URL must be a public HTTPS host", code: `outbound_url.${rejection}` });
    }
    if (input.approvedOrigins && input.approvedOrigins.length > 0 && !input.approvedOrigins.includes(origin)) {
      return reply.code(400).send({
        error: "Canvas instance origin is not in the provider's approvedOrigins allowlist",
        code: "origin_not_approved",
      });
    }

    const [existing] = await db
      .select()
      .from(integrationConnections)
      .where(
        and(
          eq(integrationConnections.tenantId, input.tenantId),
          eq(integrationConnections.connectorId, input.connectorId),
        ),
      )
      .orderBy(desc(integrationConnections.createdAt))
      .limit(1);
    if (existing && !["disconnected", "pending", "error"].includes(existing.status)) {
      const { credentials: _credentials, ...safeExisting } = existing;
      return reply.code(409).send({
        error: "This integration is already connected for this tenant",
        connection: safeExisting,
      });
    }

    const credentials = encryptConnectionCredentials({ clientId, clientSecret });
    const config = { canvasUrl: origin, authMode: "oauth2" };
    let connection;
    if (existing && existing.status !== "disconnected") {
      [connection] = await db
        .update(integrationConnections)
        .set({ status: "pending", credentials, config, updatedAt: new Date() })
        .where(eq(integrationConnections.id, existing.id))
        .returning();
    } else {
      [connection] = await db
        .insert(integrationConnections)
        .values({
          tenantId: input.tenantId,
          connectorId: input.connectorId,
          connectorName: input.connector.name,
          connectorType: input.connector.category,
          status: "pending",
          credentials,
          config,
          connectedBy: user.sub || user.userId,
        })
        .returning();
    }

    const oauth = getOAuthConfig("canvas_lms", { config, creds: { clientId, clientSecret } })!;
    const redirectUri = oauthCallbackUrl();
    let transaction;
    try {
      transaction = await createOAuthTransaction(db, {
        tenantId: input.tenantId,
        connectorId: input.connectorId,
        initiatedBy: String(user.sub || user.userId || ""),
        authorization: String(request.headers.authorization || ""),
        redirectUri,
        clientConnectionId:
          typeof input.clientConnectionId === "string" && input.clientConnectionId.length > 0
            ? input.clientConnectionId
            : undefined,
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error?.message || "OAuth transaction could not be created" });
    }

    const { credentials: _credentials, ...safeConnection } = connection;
    return {
      connection: safeConnection,
      authorizationUrl: buildAuthorizationUrl(oauth, redirectUri, transaction),
      expiresAt: transaction.expiresAt.toISOString(),
    };
  }

  app.get("/api/integrations/connectors", { schema: listConnectorsSchema }, async (request) => {
    const authUser = await optionalAuth(request);
    const queryTenant = (request.query as { tenantId?: string } | undefined)?.tenantId;
    const isPlatformAdmin = authUser?.role === "PLATFORM_ADMIN";
    const tenantId = isPlatformAdmin
      ? queryTenant || (authUser?.tenantId as string | undefined)
      : (authUser?.tenantId as string | undefined);
    const syncFlags = await resolveTenantSyncFlags(db, tenantId);
    const connectors = await listEffectiveConnectors(db, tenantId, {
      lmsWritesEnabled: lmsWritesEnabled(syncFlags),
      includePaused: true,
      includeAllTenants: Boolean(isPlatformAdmin && !queryTenant),
    });
    const posture = getProviderCredentialPosture();
    return {
      connectors: connectors.map((c: any) => ({
        ...c,
        configured:
          (posture as Record<string, { configured: boolean }>)[c.id === "canvas_lms" ? "canvas" : c.id]
            ?.configured ?? false,
      })),
    };
  });

  app.get(
    "/api/integrations/providers/posture",
    { preHandler: requireAdmin },
    async () => ({
      providers: getProviderCredentialPosture(),
    }),
  );

  /**
   * D20 Phase B Proposal 3 (B4.2): School-admin / District-admin unmatched & ambiguous student queue.
   * Refuses TEACHER / PARENT / LEARNER with 403; strictly tenant-scoped; SCHOOL_ADMIN sees only
   * their assigned school(s) (fail-closed when no school scope is present on the token).
   */
  app.get(
    "/api/integrations/connectors/:id/student-match-queue",
    { preHandler: requireStudentMatchQueueAdmin },
    async (req: any, reply: any) => {
      const user = req.user;
      const tenantId = user?.tenantId;
      const role = String(user?.role ?? "").toUpperCase();
      if (!tenantId || !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(role)) {
        return reply.code(403).send({ error: "forbidden" });
      }
      const statusFilter = String(req.query?.status ?? "pending").trim();
      const conditions = [
        eq(studentMatchQueue.tenantId, tenantId),
        eq(studentMatchQueue.connectionId, req.params.id),
        eq(studentMatchQueue.status, statusFilter),
      ];
      if (role === "SCHOOL_ADMIN") {
        const schools = actorSchoolIds(user);
        if (schools.length === 0) return { items: [] };
        conditions.push(inArray(studentMatchQueue.schoolId, schools));
      }
      const items = await db
        .select()
        .from(studentMatchQueue)
        .where(and(...conditions));
      return { items };
    },
  );

  app.post(
    "/api/integrations/connectors/:id/student-match-queue/:itemId/resolve",
    {
      preHandler: requireStudentMatchQueueAdmin,
      ...audited("integration.student_match_queue.resolved", {
        entityType: "student_match_queue",
        entityId: (r) => (r.params as { itemId?: string })?.itemId ?? "",
      }),
    },
    async (req: any, reply: any) => {
      const user = req.user;
      const tenantId = req.user?.tenantId;
      const role = String(user?.role ?? "").toUpperCase();
      if (!tenantId || !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(role)) {
        return reply.code(403).send({ error: "forbidden" });
      }
      const allowedSchoolIds = role === "SCHOOL_ADMIN" ? actorSchoolIds(user) : undefined;
      if (role === "SCHOOL_ADMIN" && (!allowedSchoolIds || allowedSchoolIds.length === 0)) {
        return reply.code(403).send({ error: "forbidden" });
      }
      const [conn] = await db
        .select({ id: integrationConnections.id })
        .from(integrationConnections)
        .where(
          and(
            eq(integrationConnections.id, req.params.id),
            eq(integrationConnections.tenantId, tenantId),
          ),
        )
        .limit(1);
      if (!conn) {
        return reply.code(404).send({ error: "connection_not_found" });
      }
      const body = (req.body ?? {}) as { action?: string; learnerId?: string };
      const action = body.action === "dismiss" ? "dismiss" : "match";
      const res = await resolveStudentMatchQueueItem(db, {
        tenantId,
        queueItemId: req.params.itemId,
        actorUserId: user.sub,
        action,
        learnerId: body.learnerId,
        allowedSchoolIds,
      });
      if (!res.ok) {
        return reply.code(res.error === "queue_item_not_found" ? 404 : 400).send({ error: res.error });
      }
      return res;
    },
  );

  app.post(
    "/api/integrations/waitlist",
    {
      schema: joinWaitlistSchema,
      preHandler: requireAuth,
      ...audited("integration.waitlist.joined", {
        entityType: "waitlist_entry",
        entityId: (r) => (r.body as { connectorId?: string })?.connectorId ?? "",
        detailsAllowlist: ["connectorId"],
      }),
    },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "Waitlist persistence is unavailable" });
      const user = (request as any).user;
      const { connectorId, districtId: bodyDistrictId, contactEmail } =
        (request.body as any) || {};
      const districtId =
        user.role === "PLATFORM_ADMIN" ? bodyDistrictId || user.tenantId : user.tenantId;
      const normalizedEmail =
        typeof contactEmail === "string" ? contactEmail.trim().toLowerCase() : "";
      if (!connectorId || !districtId || !normalizedEmail) {
        return reply.code(400).send({ error: "connectorId and contactEmail required" });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return reply.code(400).send({ error: "Invalid contactEmail" });
      }
      const connector = CONNECTORS.find((item) => item.id === connectorId);
      if (!connector) return reply.code(404).send({ error: "Connector not found" });
      if (connector.status !== "coming_soon") {
        return reply.code(400).send({ error: "This connector is already available" });
      }

      const [existing] = await db
        .select()
        .from(integrationWaitlistEntries)
        .where(
          and(
            eq(integrationWaitlistEntries.connectorId, connectorId),
            eq(integrationWaitlistEntries.districtId, districtId),
            eq(integrationWaitlistEntries.contactEmail, normalizedEmail),
          ),
        )
        .limit(1);
      if (existing) return { entry: existing, deduped: true };

      try {
        const [entry] = await db
          .insert(integrationWaitlistEntries)
          .values({
            connectorId,
            districtId,
            contactEmail: normalizedEmail,
            source: "admin_console",
          })
          .returning();
        integrationRouteLog.logger.info({ connectorId, districtId, waitlistEntryId: entry.id }, "waitlist_signup");
        return { entry };
      } catch (error: any) {
        // A concurrent identical signup can win the unique constraint. Read
        // the durable winner and return the idempotent result.
        if (error?.code === "23505") {
          const [winner] = await db
            .select()
            .from(integrationWaitlistEntries)
            .where(
              and(
                eq(integrationWaitlistEntries.connectorId, connectorId),
                eq(integrationWaitlistEntries.districtId, districtId),
                eq(integrationWaitlistEntries.contactEmail, normalizedEmail),
              ),
            )
            .limit(1);
          if (winner) return { entry: winner, deduped: true };
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/integrations/waitlist",
    { schema: listWaitlistSchema, preHandler: requireAdmin },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "Waitlist persistence is unavailable" });
      const user = (request as any).user;
      const entries =
        user.role === "PLATFORM_ADMIN"
          ? await db
              .select()
              .from(integrationWaitlistEntries)
              .orderBy(desc(integrationWaitlistEntries.createdAt))
          : await db
              .select()
              .from(integrationWaitlistEntries)
              .where(eq(integrationWaitlistEntries.districtId, user.tenantId))
              .orderBy(desc(integrationWaitlistEntries.createdAt));
      return { entries, total: entries.length };
    },
  );

  app.get(
    "/api/integrations/connectors/:connectorId",
    { schema: getConnectorSchema },
    async (request, reply) => {
      const { connectorId } = request.params as any;
      const authUser = await optionalAuth(request);
      const queryTenant = (request.query as { tenantId?: string } | undefined)?.tenantId;
      const isPlatformAdmin = authUser?.role === "PLATFORM_ADMIN";
      const tenantId = isPlatformAdmin
        ? queryTenant || (authUser?.tenantId as string | undefined)
        : (authUser?.tenantId as string | undefined);
      const syncFlags = await resolveTenantSyncFlags(db, tenantId);
      const catalog = await listEffectiveConnectors(db, tenantId, {
        lmsWritesEnabled: lmsWritesEnabled(syncFlags),
        includePaused: true,
        includeAllTenants: Boolean(isPlatformAdmin && !queryTenant),
      });
      const connector = catalog.find((c) => c.id === connectorId);
      if (!connector) return reply.code(404).send({ error: "Connector not found" });
      return connector;
    },
  );

  // Connector OAuth + connect + manual-sync routes are gated on the sisSync
  // enterprise flag (AIVO_FEATURE_SIS_SYNC) and answer 409
  // {error:"feature_disabled"} while it is off. Read-only catalogue /
  // connection / log / status routes stay readable, and disconnect stays
  // available so operators can always unwind an integration.
  app.get(
    "/api/integrations/oauth/:connectorId/authorize",
    { schema: oauthAuthorizeSchema, preHandler: [requireFeature("sisSync"), requireAdmin] },
    async (request, reply) => {
      const { connectorId } = request.params as any;
      const {
        tenantId: queryTenantId,
        redirectUri: requestedRedirectUri,
        clientConnectionId,
        syncMode: requestedSyncMode,
      } = request.query as any;
      const user = (request as any).user;
      const tenantId =
        user.role === "PLATFORM_ADMIN" ? queryTenantId || user.tenantId : user.tenantId;
      if (user.role !== "PLATFORM_ADMIN" && queryTenantId && queryTenantId !== user.tenantId) {
        return reply
          .code(403)
          .send({ error: "Cannot authorize OAuth flow for another tenant" });
      }
      if (!tenantId) return reply.code(400).send({ error: "tenantId is required" });

      const policy = await resolvePublishedProviderPolicy(db, connectorId, tenantId);
      if (!policy) return reply.code(404).send({ error: "Connector not found" });
      if (!policy.allowed) {
        return reply.code(409).send(providerPolicyRejection(policy).body);
      }
      const adapterFamily = policy.adapterFamily;
      const syncFlags = await resolveTenantSyncFlags(db, tenantId);

      let existingConnection: any = null;
      if (db && typeof db.select === "function" && (adapterFamily === "canvas_lms" || adapterFamily === "google_classroom")) {
        const [existing] = await db
          .select()
          .from(integrationConnections)
          .where(
            and(
              eq(integrationConnections.tenantId, tenantId),
              eq(integrationConnections.connectorId, connectorId),
            ),
          )
          .orderBy(desc(integrationConnections.createdAt))
          .limit(1);
        if (existing && existing.status !== "disconnected") {
          existingConnection = existing;
        }
      }

      const connectionContext: OAuthConfigContext = {
        config: existingConnection?.config,
        creds:
          adapterFamily === "canvas_lms" && existingConnection
            ? decryptConnectionCredentials(existingConnection.credentials)
            : undefined,
        syncFlags,
        providerPolicy: policy,
        syncMode: typeof requestedSyncMode === "string" ? requestedSyncMode : undefined,
      };
      const config = getOAuthConfig(adapterFamily, connectionContext);
      if (!config) return reply.code(400).send({ error: "OAuth not supported for this connector" });
      if (!config.clientId || !config.clientSecret) {
        return reply.code(503).send({
          error: `OAuth client credentials are not configured for ${connectorId}`,
        });
      }

      const redirectUri = requestedRedirectUri || oauthCallbackUrl();
      let transaction;
      try {
        transaction = await createOAuthTransaction(db, {
          tenantId,
          connectorId,
          initiatedBy: String(user.sub || user.userId || ""),
          authorization: String(request.headers.authorization || ""),
          redirectUri,
          clientConnectionId:
            typeof clientConnectionId === "string" && clientConnectionId.length > 0
              ? clientConnectionId
              : undefined,
        });
      } catch (error: any) {
        return reply.code(400).send({ error: error?.message || "OAuth transaction could not be created" });
      }

      return {
        authorizationUrl: buildAuthorizationUrl(config, redirectUri, transaction),
        expiresAt: transaction.expiresAt.toISOString(),
      };
    },
  );

  app.get(
    "/api/integrations/oauth/callback",
    { schema: oauthCallbackSchema, preHandler: requireFeature("sisSync") },
    async (request, reply) => {
      const { code, state, error: oauthError } = request.query as any;
      const safeFailure = (reason: string) =>
        reply.redirect(
          `${APP_URL.replace(/\/$/, "")}/admin/district/integrations?error=${encodeURIComponent(reason)}`,
        );

      if (typeof state !== "string" || state.length < 32) return safeFailure("invalid_state");

      try {
        const transaction = await consumeOAuthTransaction(db, state);
        if (!transaction) return safeFailure("invalid_or_expired_state");
        if (oauthError) return safeFailure(String(oauthError));
        if (typeof code !== "string" || !code) return safeFailure("missing_authorization_code");

        const policy = await resolvePublishedProviderPolicy(db, transaction.connectorId, transaction.tenantId);
        if (policy && !policy.allowed) {
          return safeFailure(policy.reason);
        }
        const adapterFamily = policy?.adapterFamily ?? transaction.connectorId;
        const syncFlags = await resolveTenantSyncFlags(db, transaction.tenantId);

        const [existing] = await db
          .select()
          .from(integrationConnections)
          .where(
            and(
              eq(integrationConnections.tenantId, transaction.tenantId),
              eq(integrationConnections.connectorId, transaction.connectorId),
            ),
          )
          .orderBy(desc(integrationConnections.createdAt))
          .limit(1);
        const live = existing && existing.status !== "disconnected" ? existing : null;
        const existingCreds =
          adapterFamily === "canvas_lms" && live
            ? (decryptConnectionCredentials(live.credentials) as Record<string, unknown>)
            : {};

        const config = getOAuthConfig(adapterFamily, {
          config: live?.config,
          creds: existingCreds,
          syncFlags,
          providerPolicy: policy,
        });
        if (!config) return safeFailure("invalid_connector");

        const tokenRes = await fetch(
          config.tokenUrl,
          tokenRequestInit(config, {
            code,
            redirect_uri: transaction.redirectUri,
            grant_type: "authorization_code",
            code_verifier: transaction.verifier,
          }),
        );

        if (!tokenRes.ok) {
          integrationRouteLog.logger.error(
            { connectorId: transaction.connectorId, status: tokenRes.status },
            "OAuth token exchange failed",
          );
          return safeFailure("token_exchange_failed");
        }

        const tokens = (await tokenRes.json()) as any;
        if (typeof tokens.access_token !== "string" || !tokens.access_token) {
          return safeFailure("provider_returned_no_access_token");
        }
        const connector = CONNECTORS.find((item) => item.id === adapterFamily);
        let storedCredentials: Record<string, unknown>;
        let configPatch: Record<string, unknown> = {};
        if (adapterFamily === "clever") {
          // The code-exchange token is a user (SSO) token; district sync
          // needs the district-app token. Store the district grant only.
          try {
            const grant = await resolveCleverDistrictGrant(tokens.access_token, config);
            storedCredentials = {
              districtId: grant.districtId,
              districtToken: grant.districtToken,
              tokenType: "district_app",
            };
            configPatch = { districtId: grant.districtId };
          } catch (err) {
            const reason = err instanceof CleverDistrictGrantError ? err.code : "clever_district_lookup_failed";
            integrationRouteLog.logger.error({ connectorId: "clever", reason }, "Clever district grant resolution failed");
            return safeFailure(reason);
          }
        } else {
          storedCredentials = {
            ...existingCreds,
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: tokens.expires_in
              ? new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString()
              : null,
            tokenType: tokens.token_type,
            scope: tokens.scope,
          };
        }
        const encryptedCredentials = encryptConnectionCredentials(storedCredentials);

        let connection;
        if (live) {
          [connection] = await db
            .update(integrationConnections)
            .set({
              status: "authorized",
              credentials: encryptedCredentials,
              ...(Object.keys(configPatch).length > 0
                ? { config: { ...((live.config as Record<string, unknown>) ?? {}), ...configPatch } }
                : {}),
              connectedAt: new Date(),
              updatedAt: new Date(),
              disconnectedAt: null,
            })
            .where(eq(integrationConnections.id, live.id))
            .returning();
        } else {
          [connection] = await db
            .insert(integrationConnections)
            .values({
              tenantId: transaction.tenantId,
              connectorId: transaction.connectorId,
              connectorName: policy?.displayName || connector?.name || transaction.connectorId,
              connectorType: connector?.category || "lms",
              status: "authorized",
              credentials: encryptedCredentials,
              config: configPatch,
              connectedBy: transaction.initiatedBy,
              connectedAt: new Date(),
            })
            .returning();
        }

        const completeUrl =
          process.env.INTEGRATION_OAUTH_COMPLETE_URL ||
          `${APP_URL.replace(/\/$/, "")}/api/integrations/oauth/complete`;
        const complete = new URL(completeUrl);
        complete.searchParams.set("remoteConnectionId", connection.id);
        complete.searchParams.set("connectorId", transaction.connectorId);
        if (transaction.clientConnectionId) {
          complete.searchParams.set("localConnectionId", transaction.clientConnectionId);
        }
        return reply.redirect(complete.toString());
      } catch (error: any) {
        integrationRouteLog.logger.error({ err: error }, "OAuth callback failed");
        return safeFailure("callback_failed");
      }
    },
  );

  app.post(
    "/api/integrations/connect",
    {
      schema: connectIntegrationSchema,
      preHandler: [requireFeature("sisSync"), requireAdmin],
      ...audited("integration.connector.connected", {
        entityType: "connection",
        entityId: (r) => (r.body as { provider?: string })?.provider ?? "",
        detailsAllowlist: ["provider"],
      }),
    },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "Integration persistence is unavailable" });
      const {
        tenantId,
        connectorId,
        credentials,
        config: connConfig,
        clientConnectionId,
      } = request.body as any;
      if (!tenantId || !connectorId) {
        return reply.code(400).send({ error: "tenantId and connectorId required" });
      }

      const user = (request as any).user;
      if (!assertTenantAccess(user, tenantId)) {
        return reply
          .status(403)
          .send({ error: "You can only manage integrations for your own tenant" });
      }

      const policy = await resolvePublishedProviderPolicy(db, connectorId, tenantId);
      if (!policy) return reply.code(404).send({ error: "Connector not found" });
      if (!policy.allowed) {
        return reply.code(409).send(providerPolicyRejection(policy).body);
      }
      const adapterFamily = policy.adapterFamily;
      const connectorMeta = CONNECTORS.find((item) => item.id === adapterFamily);
      if (!connectorMeta) return reply.code(404).send({ error: "Connector not found" });
      const connector = {
        id: policy.canonicalId,
        name: policy.displayName || connectorMeta.name,
        category: connectorMeta.category,
      };
      if (
        adapterFamily !== "canvas_lms" &&
        (policy.authType === "oauth2" || connectorMeta.authType === "oauth2")
      ) {
        return reply.code(409).send({
          error: "OAuth authorization is required for this connector",
          code: "OAUTH_AUTHORIZATION_REQUIRED",
          authorizePath: `/api/integrations/oauth/${encodeURIComponent(connectorId)}/authorize`,
        });
      }

      const credentialValues =
        credentials && typeof credentials === "object" ? Object.values(credentials) : [];
      if (
        credentialValues.length === 0 ||
        credentialValues.every((value) => typeof value !== "string" || value.trim() === "")
      ) {
        return reply.code(400).send({
          error: "Non-empty provider credentials are required before activation",
        });
      }
      if (adapterFamily === "canvas_lms" && connConfig?.authMode === "oauth2") {
        return startCanvasOAuth(request, reply, {
          tenantId,
          connectorId,
          credentials,
          connConfig,
          clientConnectionId,
          connector,
          approvedOrigins: policy.approvedOrigins,
        });
      }
      if (adapterFamily === "canvas_lms") {
        const token = credentials?.apiToken || credentials?.accessToken;
        const canvasUrl = connConfig?.canvasUrl;
        if (typeof token !== "string" || token.trim().length < 8) {
          return reply.code(400).send({ error: "Canvas API token is required" });
        }
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(String(canvasUrl));
          if (parsedUrl.protocol !== "https:") throw new Error("not https");
        } catch {
          return reply.code(400).send({ error: "A valid HTTPS Canvas instance URL is required" });
        }
        const rejection = await connectorUrlRejection(String(canvasUrl));
        if (rejection) {
          return reply
            .code(400)
            .send({ error: "The Canvas instance URL must be a public HTTPS host", code: `outbound_url.${rejection}` });
        }
        if (policy.approvedOrigins.length > 0 && !policy.approvedOrigins.includes(parsedUrl.origin)) {
          return reply.code(400).send({
            error: "Canvas instance origin is not in the provider's approvedOrigins allowlist",
            code: "origin_not_approved",
          });
        }
      }
      if (adapterFamily === "powerschool") {
        const token = credentials?.accessToken;
        const powerschoolUrl = connConfig?.powerschoolUrl;
        if (typeof token !== "string" || token.trim().length < 8) {
          return reply.code(400).send({ error: "PowerSchool access token is required" });
        }
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(String(powerschoolUrl));
          if (parsedUrl.protocol !== "https:") throw new Error("not https");
        } catch {
          return reply
            .code(400)
            .send({ error: "A valid HTTPS PowerSchool server URL is required" });
        }
        const rejection = await connectorUrlRejection(String(powerschoolUrl));
        if (rejection) {
          return reply
            .code(400)
            .send({ error: "The PowerSchool server URL must be a public HTTPS host", code: `outbound_url.${rejection}` });
        }
        if (policy.approvedOrigins.length > 0 && !policy.approvedOrigins.includes(parsedUrl.origin)) {
          return reply.code(400).send({
            error: "PowerSchool server origin is not in the provider's approvedOrigins allowlist",
            code: "origin_not_approved",
          });
        }
      }

      const [existing] = await db
        .select()
        .from(integrationConnections)
        .where(
          and(
            eq(integrationConnections.tenantId, tenantId),
            eq(integrationConnections.connectorId, connectorId),
          ),
        )
        .orderBy(desc(integrationConnections.createdAt))
        .limit(1);

      if (existing && existing.status !== "disconnected") {
        const { credentials: _credentials, ...safeExisting } = existing;
        return reply.code(409).send({
          error: "This integration is already connected for this tenant",
          connection: safeExisting,
        });
      }

      const [connection] = await db
        .insert(integrationConnections)
        .values({
          tenantId,
          connectorId,
          connectorName: connector.name,
          connectorType: connector.category,
          status: "active",
          credentials: encryptConnectionCredentials(credentials),
          config: connConfig || {},
          connectedBy: user.sub || user.userId,
          connectedAt: new Date(),
        })
        .returning();

      const { credentials: _credentials, ...safeConnection } = connection;
      return { connection: safeConnection };
    },
  );

  app.get(
    "/api/integrations/connections/:tenantId",
    { schema: listConnectionsSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as any;
      const user = (request as any).user;
      if (!assertTenantAccess(user, tenantId)) {
        return reply.status(403).send({ error: "Access denied" });
      }

      const connections = await db
        .select()
        .from(integrationConnections)
        .where(eq(integrationConnections.tenantId, tenantId))
        .orderBy(desc(integrationConnections.createdAt));

      const safeConnections = connections.map((c: any) => ({
        ...c,
        credentials: undefined,
        hasCredentials: !!c.credentials && Object.keys(c.credentials).length > 0,
      }));

      return { tenantId, connections: safeConnections };
    },
  );

  app.get(
    "/api/integrations/connection/:connectionId",
    { schema: getConnectionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { connectionId } = request.params as any;
      const [connection] = await db
        .select()
        .from(integrationConnections)
        .where(eq(integrationConnections.id, connectionId))
        .limit(1);

      if (!connection) return reply.code(404).send({ error: "Connection not found" });

      const user = (request as any).user;
      if (!assertTenantAccess(user, connection.tenantId)) {
        return reply.status(403).send({ error: "Access denied" });
      }

      return {
        ...connection,
        credentials: undefined,
        hasCredentials:
          !!connection.credentials && Object.keys(connection.credentials as any).length > 0,
      };
    },
  );

  app.delete(
    "/api/integrations/disconnect/:connectionId",
    {
      schema: disconnectIntegrationSchema,
      preHandler: requireAdmin,
      ...audited("integration.connector.disconnected", {
        entityType: "connection",
        entityId: (r) => (r.params as { connectionId?: string })?.connectionId ?? "",
      }),
    },
    async (request, reply) => {
      const { connectionId } = request.params as any;
      const user = (request as any).user;

      const connection = await assertConnectionAccess(db, user, connectionId);
      if (!connection)
        return reply.code(404).send({ error: "Connection not found or access denied" });

      // Revoke and expire active push notification registrations BEFORE wiping
      // stored credentials so stale change feeds cannot linger upstream.
      await expireConnectionNotificationRegistrations(db, connection);

      await db
        .update(integrationConnections)
        .set({
          status: "disconnected",
          disconnectedAt: new Date(),
          updatedAt: new Date(),
          credentials: {},
        })
        .where(eq(integrationConnections.id, connectionId));

      return { status: "disconnected", connectionId };
    },
  );

  app.post(
    "/api/integrations/sync/:connectionId",
    {
      schema: triggerSyncSchema,
      preHandler: [requireFeature("sisSync"), requireAdmin],
      ...audited("integration.sync.triggered", {
        entityType: "connection",
        entityId: (r) => (r.params as { connectionId?: string })?.connectionId ?? "",
      }),
    },
    async (request, reply) => {
      const { connectionId } = request.params as any;
      const { syncType = "full" } = (request.body as any) || {};
      const user = (request as any).user;

      const connection = await assertConnectionAccess(db, user, connectionId);
      if (!connection)
        return reply.code(404).send({ error: "Connection not found or access denied" });
      if (
        connection.status !== "active" &&
        connection.status !== "authorized" &&
        connection.status !== "error"
      ) {
        return reply
          .code(400)
          .send({ error: `Cannot sync connection with status: ${connection.status}` });
      }
      const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
      if (policy && !policy.allowed) {
        return reply.code(409).send(providerPolicyRejection(policy).body);
      }
      // Durable-queue path (PR3-P1-01): with a Redis-backed queue the API
      // tier ENQUEUES the job so accepted work survives a pod restart; the
      // BullMQ worker (ROLE=worker) executes it via createSyncJobHandler and
      // writes into the same sync-log row the caller polls. The in-process
      // run remains only for the in-memory dev/test queue.
      const durable = queue !== null && !(queue instanceof InMemorySyncQueue);
      const [syncLog] = await db
        .insert(integrationSyncLogs)
        .values({
          connectionId,
          syncType,
          status: durable ? "pending" : "running",
          triggeredBy: user.sub || user.userId,
        })
        .returning();

      await db
        .update(integrationConnections)
        .set({ status: "syncing", updatedAt: new Date() })
        .where(eq(integrationConnections.id, connectionId));

      if (durable) {
        const jobType: SyncJobType = syncType === "delta" ? "sync.delta" : "sync.full";
        try {
          await queue!.enqueue({
            type: jobType,
            tenantId: connection.tenantId,
            connectorId: connection.connectorId,
            // B04: roster jobs carry the same immutable connection + grant
            // binding as instructional jobs.
            connectionId: connection.id,
            grantGeneration: connection.connectedAt
              ? new Date(connection.connectedAt).toISOString()
              : null,
            syncLogId: syncLog.id,
            attempt: 1,
          });
        } catch (err: any) {
          // Enqueue failed → the request was NOT accepted. Surface it and
          // leave a terminal log so nothing pretends to be in flight.
          await db
            .update(integrationSyncLogs)
            .set({ status: "failed", errors: [`enqueue failed: ${err?.message ?? err}`], completedAt: new Date() })
            .where(eq(integrationSyncLogs.id, syncLog.id));
          await db
            .update(integrationConnections)
            .set({ status: "error", updatedAt: new Date() })
            .where(eq(integrationConnections.id, connectionId));
          return reply.code(503).send({ error: "sync queue unavailable — request not accepted" });
        }
        return {
          status: "sync_queued",
          connectionId,
          syncId: syncLog.id,
          startedAt: syncLog.startedAt,
        };
      }

      runSyncInBackground(db, connection, syncLog.id, {
        actor: { id: String(user.sub || user.userId || ""), role: String(user.role || "system") },
      }).catch((err: any) => {
        integrationRouteLog.logger.error({ err, connectionId }, "connector sync failed");
      });

      return {
        status: "sync_started",
        connectionId,
        syncId: syncLog.id,
        startedAt: syncLog.startedAt,
      };
    },
  );

  app.get(
    "/api/integrations/sync-logs/:connectionId",
    { schema: listSyncLogsSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { connectionId } = request.params as any;
      const user = (request as any).user;

      const connection = await assertConnectionAccess(db, user, connectionId);
      if (!connection)
        return reply.code(404).send({ error: "Connection not found or access denied" });

      const logs = await db
        .select()
        .from(integrationSyncLogs)
        .where(eq(integrationSyncLogs.connectionId, connectionId))
        .orderBy(desc(integrationSyncLogs.startedAt))
        .limit(20);

      return { logs };
    },
  );

  app.get(
    "/api/integrations/sync/:syncId/status",
    { schema: getSyncStatusSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { syncId } = request.params as any;
      const user = (request as any).user;
      const [log] = await db
        .select()
        .from(integrationSyncLogs)
        .where(eq(integrationSyncLogs.id, syncId))
        .limit(1);

      if (!log) return reply.code(404).send({ error: "Sync log not found" });

      // Tenant/connection ownership check. Without it, any authenticated caller
      // from ANY tenant could read another tenant's sync status — counts and the
      // raw errors[] — by knowing or guessing a syncId (the sibling reads all
      // gate on assertConnectionAccess; this one was the lone exception). Resolve
      // the log's owning connection and 404 with the SAME shape as a missing log
      // so cross-tenant existence isn't leaked.
      const connection = await assertConnectionAccess(db, user, log.connectionId);
      if (!connection) return reply.code(404).send({ error: "Sync log not found" });

      return log;
    },
  );

  app.get(
    "/api/integrations/roster-mappings/:connectionId",
    { schema: listRosterMappingsSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { connectionId } = request.params as any;
      const { type } = request.query as any;
      const user = (request as any).user;

      const connection = await assertConnectionAccess(db, user, connectionId);
      if (!connection)
        return reply.code(404).send({ error: "Connection not found or access denied" });

      let query = db
        .select()
        .from(integrationRosterMappings)
        .where(eq(integrationRosterMappings.connectionId, connectionId));

      if (type) {
        query = db
          .select()
          .from(integrationRosterMappings)
          .where(
            and(
              eq(integrationRosterMappings.connectionId, connectionId),
              eq(integrationRosterMappings.externalType, type),
            ),
          );
      }

      const mappings = await query.orderBy(desc(integrationRosterMappings.lastSyncedAt)).limit(100);
      return { mappings };
    },
  );
}

export async function runSyncInBackground(
  db: any,
  connection: any,
  syncLogId: string,
  opts: { actor?: SisImportJobActor } = {},
) {
  const startTime = Date.now();
  let recordsSynced = 0;
  let recordsFailed = 0;
  let recordsSkipped = 0;
  let canonicalImport: any;
  const errors: any[] = [];

  try {
    const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
    if (policy && !policy.allowed) {
      await db
        .update(integrationSyncLogs)
        .set({
          status: "failed",
          errors: [{ message: `Sync blocked by provider policy: ${policy.reason}`, code: policy.reason }],
          completedAt: new Date(),
          durationMs: Date.now() - startTime,
        })
        .where(eq(integrationSyncLogs.id, syncLogId));
      await db
        .update(integrationConnections)
        .set({
          status: connection.status === "syncing" ? "active" : connection.status || "active",
          updatedAt: new Date(),
        })
        .where(eq(integrationConnections.id, connection.id));
      return;
    }
    const adapterFamily = policy?.adapterFamily ?? connection.connectorId;

    // Transparent envelope decryption (legacy plaintext rows pass through).
    let creds = decryptConnectionCredentials(connection.credentials) as any;

    // Refresh an expiring OAuth2 access token before the pull so a long-lived
    // connection doesn't fail once its initial token lapses. Rotated tokens are
    // persisted (re-encrypted) so the next sync starts fresh.
    const refresh = await refreshOAuthCredsIfNeeded(adapterFamily, creds, {
      connectionConfig: connection.config,
    });
    if (refresh.refreshed) {
      creds = refresh.creds;
      try {
        await db
          .update(integrationConnections)
          .set({ credentials: encryptConnectionCredentials(creds), updatedAt: new Date() })
          .where(eq(integrationConnections.id, connection.id));
      } catch (err: any) {
        // Non-fatal: the in-memory refreshed token still drives this sync; the
        // next run refreshes again. Never abort the sync on a persist hiccup.
        console.warn(`[integration-svc] token refresh persist failed for ${connection.id}:`, err?.message ?? err);
      }
    }

    switch (adapterFamily) {
      case "google_classroom":
        const gcResult = await syncGoogleClassroom(db, connection, creds, fetch, opts.actor);
        recordsSynced = gcResult.synced;
        recordsFailed = gcResult.failed;
        recordsSkipped = gcResult.skipped;
        errors.push(...gcResult.errors);
        canonicalImport = gcResult.canonicalImport;
        break;

      case "clever":
        const cleverResult = await syncClever(db, connection, creds, fetch, opts.actor);
        recordsSynced = cleverResult.synced;
        recordsFailed = cleverResult.failed;
        recordsSkipped = cleverResult.skipped;
        errors.push(...cleverResult.errors);
        canonicalImport = cleverResult.canonicalImport;
        break;

      case "classlink":
        const clResult = await syncClassLink(db, connection, creds, fetch, opts.actor);
        recordsSynced = clResult.synced;
        recordsFailed = clResult.failed;
        recordsSkipped = clResult.skipped;
        errors.push(...clResult.errors);
        canonicalImport = clResult.canonicalImport;
        break;

      case "canvas_lms":
        const canvasResult = await syncCanvasLMS(db, connection, creds, fetch, opts.actor);
        recordsSynced = canvasResult.synced;
        recordsFailed = canvasResult.failed;
        recordsSkipped = canvasResult.skipped;
        errors.push(...canvasResult.errors);
        canonicalImport = canvasResult.canonicalImport;
        break;

      case "schoology":
        const schoologyResult = await syncSchoology(db, connection, creds, fetch, opts.actor);
        recordsSynced = schoologyResult.synced;
        recordsFailed = schoologyResult.failed;
        recordsSkipped = schoologyResult.skipped;
        errors.push(...schoologyResult.errors);
        canonicalImport = schoologyResult.canonicalImport;
        break;

      case "powerschool":
        const psResult = await syncPowerSchool(db, connection, creds, fetch, opts.actor);
        recordsSynced = psResult.synced;
        recordsFailed = psResult.failed;
        recordsSkipped = psResult.skipped;
        errors.push(...psResult.errors);
        canonicalImport = psResult.canonicalImport;
        break;

      default:
        errors.push({ message: `No sync handler for connector: ${connection.connectorId}` });
    }

    const durationMs = Date.now() - startTime;
    const finalStatus =
      errors.length > 0 && recordsSynced === 0
        ? "failed"
        : errors.length > 0
          ? "partial"
          : "completed";

    // Surface the canonical-import handoff (jobId/status or skip reason) on the
    // sync log's details JSON, merged over whatever is already there so the
    // worker path's `{ queueJob, attempt }` written at the running transition
    // survives. Best-effort read: a merge failure never blocks the terminal write.
    let details: Record<string, unknown> | undefined;
    if (canonicalImport) {
      let prior: Record<string, unknown> = {};
      try {
        const [current] = await db
          .select()
          .from(integrationSyncLogs)
          .where(eq(integrationSyncLogs.id, syncLogId))
          .limit(1);
        prior = (current?.details as Record<string, unknown>) ?? {};
      } catch {
        // keep {} — canonicalImport still lands
      }
      details = { ...prior, canonicalImport };
    }

    await db
      .update(integrationSyncLogs)
      .set({
        status: finalStatus,
        recordsSynced,
        recordsFailed,
        recordsSkipped,
        errors,
        ...(details ? { details } : {}),
        completedAt: new Date(),
        durationMs,
      })
      .where(eq(integrationSyncLogs.id, syncLogId));

    await db
      .update(integrationConnections)
      .set({
        status: "active",
        lastSyncAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(integrationConnections.id, connection.id));
  } catch (err: any) {
    await db
      .update(integrationSyncLogs)
      .set({
        status: "failed",
        errors: [{ message: err.message }],
        completedAt: new Date(),
        durationMs: Date.now() - startTime,
      })
      .where(eq(integrationSyncLogs.id, syncLogId));

    await db
      .update(integrationConnections)
      .set({ status: "error", updatedAt: new Date() })
      .where(eq(integrationConnections.id, connection.id));
  }
}

/**
 * WS3 — feed a provider sync's extracted roster into the canonical durable
 * importer (`enqueueSisImportJob`), the same pipeline behind
 * POST /api/sis/import-export (transform → diff → apply via RosterWriter into
 * identity-svc / tenant-svc). This is ADDITIVE to the
 * integration_roster_mappings staging writes — the mapping-review UI keeps
 * reading those — so a failure here must never fail a sync whose staging
 * writes succeeded: enqueue/extract errors are recorded on the sync log's
 * errors array and the run continues (final status becomes "partial").
 * While the sisSync enterprise flag is OFF the import is skipped and recorded
 * as such — the worker/scheduled sync paths are not behind the trigger
 * route's requireFeature gate, so the flag is re-checked here. A connection
 * without a tenantId (unit-test fixtures; defensive in prod) is also skipped:
 * a SIS import always targets exactly one tenant boundary.
 */
async function enqueueCanonicalRosterImport(
  db: any,
  connection: any,
  actor: SisImportJobActor | undefined,
  errors: any[],
  buildExport: () => NormalizedRosterExport | Promise<NormalizedRosterExport>,
): Promise<{ jobId?: string; status: string; deduplicated?: boolean; reason?: string }> {
  if (!isFeatureEnabled("sisSync")) {
    return { status: "skipped", reason: "feature_disabled" };
  }
  if (!connection?.tenantId) {
    return { status: "skipped", reason: "missing_tenant" };
  }
  try {
    const exported = await buildExport();
    const handle = await enqueueSisImportJob(
      {
        tenantId: connection.tenantId,
        vendor: connection.connectorId,
        schools: exported.schools,
        teachers: exported.teachers,
        students: exported.students,
        classes: exported.classes,
        enrollments: exported.enrollments,
        actor: actor ?? {
          id: connection.connectedBy ?? "system:integration-sync",
          role: "system",
        },
      },
      { db },
    );
    return { jobId: handle.jobId, status: handle.status, deduplicated: handle.deduplicated };
  } catch (err: any) {
    errors.push({
      message: `Canonical roster import enqueue failed (${connection.connectorId}): ${err?.message ?? err}`,
    });
    return { status: "failed", reason: String(err?.message ?? err) };
  }
}

export async function syncGoogleClassroom(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };

  try {
    // Canonical extract — paginates courses + per-course teachers/students and dedups users
    // across courses (see connectors/google_classroom). 401 → re-auth message via thrown error.
    const snapshot = await extractGoogleClassroom(
      { accessToken: creds.accessToken },
      fetchImpl as unknown as typeof fetch,
    );

    const courseTeacherExternalIds = new Map<string, string[]>();
    for (const enrollment of snapshot.enrollments) {
      if (enrollment.role === "teacher") {
        const list = courseTeacherExternalIds.get(enrollment.classSourcedId) ?? [];
        if (!list.includes(enrollment.userSourcedId)) list.push(enrollment.userSourcedId);
        courseTeacherExternalIds.set(enrollment.classSourcedId, list);
      }
    }
    const teacherEmailsByExternalId = new Map<string, string>();

    // Classes → class roster mappings.
    for (const klass of snapshot.classes) {
      try {
        const teacherExternalIds = courseTeacherExternalIds.get(klass.sourcedId) ?? [];
        await db
          .insert(integrationRosterMappings)
          .values({
            connectionId: connection.id,
            externalId: klass.sourcedId,
            externalType: "class",
            aivoType: "class",
            externalData: {
              name: klass.title,
              classCode: klass.classCode,
              teacherExternalIds,
            },
            lastSyncedAt: new Date(),
          })
          .onConflictDoNothing();
        result.synced++;
      } catch {
        result.failed++;
      }
    }

    // Users → learner/teacher roster mappings (deduped; primaryRole decides the AIVO type).
    for (const user of snapshot.users) {
      try {
        const isTeacher = user.primaryRole === "teacher";
        if (isTeacher && user.email) {
          teacherEmailsByExternalId.set(user.sourcedId, user.email);
        }
        await db
          .insert(integrationRosterMappings)
          .values({
            connectionId: connection.id,
            externalId: user.sourcedId,
            externalType: isTeacher ? "teacher" : "student",
            aivoType: isTeacher ? "teacher" : "learner",
            externalData: { name: `${user.givenName} ${user.familyName}`.trim(), email: user.email, roles: user.roles },
            lastSyncedAt: new Date(),
          })
          .onConflictDoNothing();
        result.synced++;
      } catch {
        result.failed++;
      }
    }

    await syncClassroomCoTeachersForConnection(db, connection, {
      courseTeacherExternalIds,
      teacherEmailsByExternalId,
      actorUserId: actor?.id ?? null,
    });

    // Canonical import (ADDITIVE to the staging writes above): the snapshot
    // is already in scope, so project it onto the SIS import shape and hand
    // it to the durable importer. Self-contained failure handling.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      () => snapshotToNormalizedExport(snapshot),
    );
  } catch (err: any) {
    result.errors.push({ message: `Google Classroom sync error: ${err.message}` });
  }

  return result;
}

export async function syncClever(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };
  const apiBase = "https://api.clever.com/v3.0";

  try {
    // District-wide Secure Sync reads need the district-app token — an SSO
    // (user) token cannot read sections or other users' rosters.
    let token: string;
    try {
      token = await cleverSyncToken(
        creds ?? {},
        {
          clientId: process.env.CLEVER_CLIENT_ID || "",
          clientSecret: process.env.CLEVER_CLIENT_SECRET || "",
        },
        fetchImpl as unknown as typeof fetch,
      );
    } catch (err: any) {
      result.errors.push({ message: `Clever district authorization missing: ${err.message}`, code: "REAUTH_REQUIRED" });
      return result;
    }

    const districtRes = await fetchImpl(`${apiBase}/districts`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!districtRes.ok) {
      result.errors.push({ message: `Clever API auth failed: ${districtRes.status}` });
      return result;
    }

    const studentsRes = await fetchImpl(`${apiBase}/users?role=student&limit=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (studentsRes.ok) {
      const studentsData = (await studentsRes.json()) as any;
      for (const student of studentsData.data || []) {
        try {
          await db
            .insert(integrationRosterMappings)
            .values({
              connectionId: connection.id,
              externalId: student.data?.id || student.id,
              externalType: "student",
              aivoType: "learner",
              externalData: {
                name: `${student.data?.name?.first || ""} ${student.data?.name?.last || ""}`.trim(),
                email: student.data?.email,
                grade: student.data?.grade,
                school: student.data?.school,
                sisId: student.data?.sis_id,
              },
              lastSyncedAt: new Date(),
            })
            .onConflictDoNothing();
          result.synced++;
        } catch {
          result.failed++;
        }
      }
    }

    const teachersRes = await fetchImpl(`${apiBase}/users?role=teacher&limit=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (teachersRes.ok) {
      const teachersData = (await teachersRes.json()) as any;
      for (const teacher of teachersData.data || []) {
        try {
          await db
            .insert(integrationRosterMappings)
            .values({
              connectionId: connection.id,
              externalId: teacher.data?.id || teacher.id,
              externalType: "teacher",
              aivoType: "teacher",
              externalData: {
                name: `${teacher.data?.name?.first || ""} ${teacher.data?.name?.last || ""}`.trim(),
                email: teacher.data?.email,
                school: teacher.data?.school,
                sisId: teacher.data?.sis_id,
              },
              lastSyncedAt: new Date(),
            })
            .onConflictDoNothing();
          result.synced++;
        } catch {
          result.failed++;
        }
      }
    }

    const sectionsRes = await fetchImpl(`${apiBase}/sections?limit=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (sectionsRes.ok) {
      const sectionsData = (await sectionsRes.json()) as any;
      for (const section of sectionsData.data || []) {
        try {
          await db
            .insert(integrationRosterMappings)
            .values({
              connectionId: connection.id,
              externalId: section.data?.id || section.id,
              externalType: "section",
              aivoType: "class",
              externalData: {
                name: section.data?.name,
                subject: section.data?.subject,
                course: section.data?.course,
                grade: section.data?.grade,
                students: section.data?.students,
                teacher: section.data?.teacher,
              },
              lastSyncedAt: new Date(),
            })
            .onConflictDoNothing();
          result.synced++;
        } catch {
          result.failed++;
        }
      }
    }

    // Canonical import (ADDITIVE to the staging writes above). The inline
    // fetches lack schools + section membership, so reuse the canonical
    // Clever extractor (schools/terms/courses/users/sections) and project its
    // snapshot onto the SIS import shape. Self-contained failure handling —
    // an extract or enqueue error records on the log without failing the sync.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      async () =>
        snapshotToNormalizedExport(
          await extractClever(
            { token },
            fetchImpl as unknown as typeof fetch,
          ),
        ),
    );
  } catch (err: any) {
    result.errors.push({ message: `Clever sync error: ${err.message}` });
  }

  return result;
}

export async function syncClassLink(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };
  const apiBase = "https://nodeapi.classlink.com";

  try {
    const usersRes = await fetchImpl(`${apiBase}/v2/my/users`, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
    });

    if (!usersRes.ok) {
      result.errors.push({ message: `ClassLink API failed: ${usersRes.status}` });
      return result;
    }

    const users = (await usersRes.json()) as any[];
    for (const user of Array.isArray(users) ? users : []) {
      try {
        const role =
          user.Role === "Student" ? "student" : user.Role === "Teacher" ? "teacher" : "other";
        if (role === "other") {
          result.skipped++;
          continue;
        }

        await db
          .insert(integrationRosterMappings)
          .values({
            connectionId: connection.id,
            externalId: user.UserId || user.SourcedId,
            externalType: role,
            aivoType: role === "student" ? "learner" : "teacher",
            externalData: {
              name: `${user.FirstName || ""} ${user.LastName || ""}`.trim(),
              email: user.Email,
              role: user.Role,
              org: user.OrgName,
              grade: user.Grade,
            },
            lastSyncedAt: new Date(),
          })
          .onConflictDoNothing();
        result.synced++;
      } catch {
        result.failed++;
      }
    }

    const classesRes = await fetchImpl(`${apiBase}/v2/my/classes`, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
    });

    let classesRaw: any[] = [];
    if (classesRes.ok) {
      const classes = (await classesRes.json()) as any[];
      classesRaw = Array.isArray(classes) ? classes : [];
      for (const cls of classesRaw) {
        try {
          await db
            .insert(integrationRosterMappings)
            .values({
              connectionId: connection.id,
              externalId: cls.SourcedId || cls.ClassId,
              externalType: "class",
              aivoType: "class",
              externalData: {
                name: cls.Title || cls.ClassName,
                subject: cls.Subject,
                grade: cls.Grade,
                course: cls.CourseTitle,
              },
              lastSyncedAt: new Date(),
            })
            .onConflictDoNothing();
          result.synced++;
        } catch {
          result.failed++;
        }
      }
    }

    // Canonical import (ADDITIVE to the staging writes above), built from the
    // SAME payloads fetched above — no second provider round-trip.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      () => buildClassLinkExport(Array.isArray(users) ? users : [], classesRaw),
    );
  } catch (err: any) {
    result.errors.push({ message: `ClassLink sync error: ${err.message}` });
  }

  return result;
}

export async function syncCanvasLMS(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };
  const baseUrl = (connection.config as any)?.canvasUrl;
  const apiToken = creds.apiToken || creds.accessToken;

  if (!baseUrl) {
    result.errors.push({
      message: "Canvas URL not configured. Set the Canvas instance URL in connection config.",
    });
    return result;
  }
  const canvasRejection = await connectorUrlRejection(String(baseUrl));
  if (canvasRejection) {
    result.errors.push({ message: `Canvas URL refused (outbound_url.${canvasRejection}); the API token was not sent.` });
    return result;
  }

  try {
    const coursesRes = await fetchImpl(
      `${baseUrl}/api/v1/courses?enrollment_state=active&per_page=100`,
      {
        headers: { Authorization: `Bearer ${apiToken}` },
      },
    );

    if (!coursesRes.ok) {
      result.errors.push({ message: `Canvas API failed: ${coursesRes.status}` });
      return result;
    }

    const courses = (await coursesRes.json()) as any[];
    const enrollmentsByCourse: Record<string, any[]> = {};
    for (const course of courses) {
      try {
        await db
          .insert(integrationRosterMappings)
          .values({
            connectionId: connection.id,
            externalId: String(course.id),
            externalType: "class",
            aivoType: "class",
            externalData: {
              name: course.name,
              courseCode: course.course_code,
              enrollments: course.total_students,
            },
            lastSyncedAt: new Date(),
          })
          .onConflictDoNothing();
        result.synced++;

        const enrollmentsRes = await fetchImpl(
          `${baseUrl}/api/v1/courses/${course.id}/enrollments?per_page=100`,
          {
            headers: { Authorization: `Bearer ${apiToken}` },
          },
        );

        if (enrollmentsRes.ok) {
          const enrollments = (await enrollmentsRes.json()) as any[];
          enrollmentsByCourse[String(course.id)] = Array.isArray(enrollments) ? enrollments : [];
          for (const enrollment of enrollments) {
            const type =
              enrollment.type === "StudentEnrollment"
                ? "student"
                : enrollment.type === "TeacherEnrollment"
                  ? "teacher"
                  : null;
            if (!type) {
              result.skipped++;
              continue;
            }

            try {
              await db
                .insert(integrationRosterMappings)
                .values({
                  connectionId: connection.id,
                  externalId: String(enrollment.user_id),
                  externalType: type,
                  aivoType: type === "student" ? "learner" : "teacher",
                  externalData: {
                    name: enrollment.user?.name,
                    email: enrollment.user?.login_id,
                    courseId: String(course.id),
                    courseName: course.name,
                    enrollmentState: enrollment.enrollment_state,
                  },
                  lastSyncedAt: new Date(),
                })
                .onConflictDoNothing();
              result.synced++;
            } catch {
              result.failed++;
            }
          }
        }
      } catch (err: any) {
        result.errors.push({ message: `Error syncing Canvas course ${course.id}: ${err.message}` });
        result.failed++;
      }
    }

    // Canonical import (ADDITIVE to the staging writes above), built from the
    // SAME payloads fetched above — no second provider round-trip.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      () => buildCanvasExport(Array.isArray(courses) ? courses : [], enrollmentsByCourse),
    );
  } catch (err: any) {
    result.errors.push({ message: `Canvas sync error: ${err.message}` });
  }

  return result;
}

type FetchLike = (url: string, init?: any) => Promise<any>;

/**
 * Schoology roster sync (REST API v1).
 *
 * Pulls students, teachers, and sections and maps them into
 * integration_roster_mappings. `fetchImpl` is injectable for tests; production
 * uses the global fetch with the connection's OAuth2 access token.
 *
 * @see https://developers.schoology.com/api-documentation/rest-api-v1
 */
export async function syncSchoology(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };
  const apiBase = (connection.config as any)?.schoologyApiBase || "https://api.schoology.com/v1";
  const token = creds.accessToken || creds.apiToken;

  if (!token) {
    result.errors.push({ message: "Schoology access token missing from credentials." });
    return result;
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  const upsert = async (
    externalId: string,
    externalType: string,
    aivoType: string,
    externalData: Record<string, unknown>,
  ) => {
    try {
      await db
        .insert(integrationRosterMappings)
        .values({
          connectionId: connection.id,
          externalId,
          externalType,
          aivoType,
          externalData,
          lastSyncedAt: new Date(),
        })
        .onConflictDoNothing();
      result.synced++;
    } catch {
      result.failed++;
    }
  };

  try {
    // Users (students + teachers). Schoology paginates with start/limit and
    // exposes the role via `role_id`; the `users` collection is under `user`.
    const usersRes = await fetchImpl(`${apiBase}/users?limit=200`, { headers });
    if (!usersRes.ok) {
      result.errors.push({ message: `Schoology users fetch failed: ${usersRes.status}` });
      return result;
    }
    const usersData = (await usersRes.json()) as any;
    for (const u of usersData.user || []) {
      const isTeacher =
        u.role_id != null && String(u.role_id) === String(usersData.teacher_role_id);
      const type = isTeacher ? "teacher" : "student";
      await upsert(String(u.uid ?? u.id), type, type === "student" ? "learner" : "teacher", {
        name: u.name_display || `${u.name_first || ""} ${u.name_last || ""}`.trim(),
        email: u.primary_email,
        gradeLevel: u.grad_year,
        schoolId: u.school_id,
        username: u.username,
      });
    }

    // Sections (classes).
    const sectionsRes = await fetchImpl(`${apiBase}/sections?limit=200`, { headers });
    let sectionsRaw: Record<string, any> = { section: [] };
    if (sectionsRes.ok) {
      const sectionsData = (await sectionsRes.json()) as any;
      sectionsRaw = sectionsData;
      for (const s of sectionsData.section || []) {
        await upsert(String(s.id), "section", "class", {
          name: s.section_title || s.course_title,
          courseTitle: s.course_title,
          gradeLevel: s.grade_level_range,
          schoolId: s.school_id,
        });
      }
    }

    // Canonical import (ADDITIVE to the staging writes above), built from the
    // SAME payloads fetched above — no second provider round-trip. Role
    // deduction (role_id vs teacher_role_id) matches the staging mapping.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      () => buildSchoologyExport(usersData, sectionsRaw),
    );
  } catch (err: any) {
    result.errors.push({ message: `Schoology sync error: ${err.message}` });
  }

  return result;
}

/**
 * PowerSchool SIS roster sync (PowerQuery / core resources under /ws/v1).
 *
 * Pulls students, staff, and sections for the configured server. The server
 * host comes from the connection config; the OAuth2 client-credentials access
 * token comes from the stored credentials. `fetchImpl` is injectable for tests.
 *
 * @see https://support.powerschool.com/developer/
 */
export async function syncPowerSchool(
  db: any,
  connection: any,
  creds: any,
  fetchImpl: FetchLike = fetch,
  actor?: SisImportJobActor,
) {
  const result = {
    synced: 0,
    failed: 0,
    skipped: 0,
    errors: [] as any[],
    canonicalImport: undefined as any,
  };
  const host = ((connection.config as any)?.powerschoolUrl || creds.host || "").replace(/\/$/, "");
  const token = creds.accessToken;

  if (!host) {
    result.errors.push({ message: "PowerSchool server URL not configured in connection config." });
    return result;
  }
  if (!token) {
    result.errors.push({ message: "PowerSchool access token missing from credentials." });
    return result;
  }
  const psRejection = await connectorUrlRejection(host);
  if (psRejection) {
    result.errors.push({ message: `PowerSchool URL refused (outbound_url.${psRejection}); the access token was not sent.` });
    return result;
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  const upsert = async (
    externalId: string,
    externalType: string,
    aivoType: string,
    externalData: Record<string, unknown>,
  ) => {
    try {
      await db
        .insert(integrationRosterMappings)
        .values({
          connectionId: connection.id,
          externalId,
          externalType,
          aivoType,
          externalData,
          lastSyncedAt: new Date(),
        })
        .onConflictDoNothing();
      result.synced++;
    } catch {
      result.failed++;
    }
  };

  try {
    // Students: /ws/v1/district/student returns { students: { student: [...] } }.
    const studentsRes = await fetchImpl(`${host}/ws/v1/district/student?pagesize=200`, { headers });
    if (!studentsRes.ok) {
      result.errors.push({ message: `PowerSchool student fetch failed: ${studentsRes.status}` });
      return result;
    }
    const studentsData = (await studentsRes.json()) as any;
    const students = studentsData.students?.student || [];
    for (const s of Array.isArray(students) ? students : [students]) {
      const name = s.name || {};
      await upsert(String(s.id ?? s.local_id), "student", "learner", {
        name: `${name.first_name || ""} ${name.last_name || ""}`.trim(),
        gradeLevel: s.school_enrollment?.grade_level,
        schoolId: s.school_enrollment?.school_number,
        studentNumber: s.local_id,
        dob: s.demographics?.birth_date,
      });
    }

    // Staff: /ws/v1/district/staff.
    const staffRes = await fetchImpl(`${host}/ws/v1/district/staff?pagesize=200`, { headers });
    let staffRaw: Record<string, any> = {};
    if (staffRes.ok) {
      const staffData = (await staffRes.json()) as any;
      staffRaw = staffData;
      const staff = staffData.staffs?.staff || [];
      for (const t of Array.isArray(staff) ? staff : [staff]) {
        const name = t.name || {};
        await upsert(String(t.id ?? t.local_id), "teacher", "teacher", {
          name: `${name.first_name || ""} ${name.last_name || ""}`.trim(),
          email: t.emails?.work_email,
          schoolId: t.school_affiliations?.school_affiliation?.[0]?.school_number,
        });
      }
    }

    // Sections: /ws/v1/district/section.
    const sectionsRes = await fetchImpl(`${host}/ws/v1/district/section?pagesize=200`, { headers });
    let sectionsRaw: Record<string, any> = {};
    if (sectionsRes.ok) {
      const sectionsData = (await sectionsRes.json()) as any;
      sectionsRaw = sectionsData;
      const sections = sectionsData.sections?.section || [];
      for (const sec of Array.isArray(sections) ? sections : [sections]) {
        await upsert(String(sec.id), "section", "class", {
          name: sec.section_number,
          courseId: sec.course_id,
          termId: sec.term_id,
          teacherId: sec.staff_id,
          schoolId: sec.school_id,
        });
      }
    }

    // Canonical import (ADDITIVE to the staging writes above), built from the
    // SAME payloads fetched above — no second provider round-trip.
    result.canonicalImport = await enqueueCanonicalRosterImport(
      db,
      connection,
      actor,
      result.errors,
      () => buildPowerSchoolExport(studentsData, staffRaw, sectionsRaw),
    );
  } catch (err: any) {
    result.errors.push({ message: `PowerSchool sync error: ${err.message}` });
  }

  return result;
}
