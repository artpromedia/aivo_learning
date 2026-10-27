import { and, eq, lt, gt, isNull, desc } from "drizzle-orm";
import {
  ltiPlatforms,
  ltiDeployments,
  ltiContexts,
  ltiResourceLinks,
  ltiAgsLineitems,
  ltiOidcNonces,
  ltiContextMemberships,
  type Database,
} from "@aivo/db";

/**
 * LTI 1.3 runtime persistence.
 *
 * Sprint 1 closed the migration-0045 gap: the launch route writes the launch
 * structure into lti_contexts / lti_resource_links / lti_ags_lineitems so
 * resource-link reuse and AGS score write-back work across launches. The
 * OIDC login + NRPS leg (migration drizzle/0154) adds single-use login
 * secrets (lti_oidc_nonces) and the per-context roster
 * (lti_context_memberships) that the NRPS endpoint serves.
 *
 * All upserts are idempotent (keyed on the platform's natural LTI
 * identifiers) so a repeat launch of the same context/link reuses the
 * existing rows instead of duplicating them.
 */

export type LtiDb = Database;

/** Raised when a launch arrives for a platform AIVO is not registered against. */
export class UnregisteredPlatformError extends Error {
  constructor(issuer: string, clientId: string) {
    super(`LTI platform not registered: issuer=${issuer} client_id=${clientId}`);
    this.name = "UnregisteredPlatformError";
  }
}

/**
 * Raised when a launch names a deployment_id the platform registration does
 * not list. A platform with NO admin-registered deployments accepts any (a
 * launch records it with registered=false, which never locks out the next
 * deployment); once an admin registers deployments, only those may launch.
 */
export class UnregisteredDeploymentError extends Error {
  constructor(issuer: string, deploymentId: string) {
    super(`LTI deployment not registered for platform ${issuer}: ${deploymentId}`);
    this.name = "UnregisteredDeploymentError";
  }
}

export interface LaunchUserInput {
  /** The platform's stable user id — the id_token `sub`. */
  sub: string;
  email?: string;
  name?: string;
  /** LIS role URIs from the launch roles claim. */
  roles?: string[];
  /** The AIVO role the launch mapped to. */
  aivoRole?: string;
}

export interface LaunchPersistInput {
  issuer: string;
  /** The `aud` of the id_token — the OAuth client_id AIVO was issued. */
  clientId: string;
  deploymentId: string;
  context?: { id?: string; label?: string; title?: string };
  resourceLink?: { id?: string; title?: string };
  targetLinkUri?: string;
  /** When present the launching user is upserted into the context roster (NRPS). */
  user?: LaunchUserInput;
}

export interface LaunchPersistResult {
  platformId: string;
  /** Tenant that owns the registered platform (drives web-session scoping). */
  tenantId: string | null;
  deploymentRowId: string;
  contextRowId: string | null;
  resourceLinkRowId: string | null;
}

// ─────────────────────── Admin platform registration ───────────────────────
//
// Sprint 6 (closeout): onboarding an LMS no longer needs a manual DB insert.
// A tenant admin registers the platform (issuer, client_id, JWKS + OAuth URLs)
// and its deployment ids; launches for an unregistered (issuer, client_id) are
// still rejected by persistLaunch above.

export interface PlatformDeploymentInput {
  deploymentId: string;
  label?: string;
}

export interface RegisterPlatformInput {
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label?: string;
  /** Extra https origins AGS line items may live on (normalized origins). */
  agsEndpoints?: string[];
  deployments?: PlatformDeploymentInput[];
}

export interface PlatformView {
  id: string;
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label: string | null;
  agsEndpoints: string[];
  createdAt: string;
  deployments: Array<{ id: string; deploymentId: string; label: string | null }>;
}

/**
 * Thrown when a (issuer, client_id) pair is already registered by another
 * tenant. Re-registration must never move a platform between tenants: the
 * row's jwks/token URLs decide whose launches verify and who can mint AGS
 * tokens, so a cross-tenant overwrite is a takeover, not an update.
 */
export class PlatformOwnedByAnotherTenantError extends Error {
  constructor() {
    super("platform (issuer, client_id) is registered to another tenant");
    this.name = "PlatformOwnedByAnotherTenantError";
  }
}

/**
 * Register (or update) an LTI platform and its deployments, keyed on the
 * natural (issuer, client_id) identity so re-registration is idempotent —
 * within one tenant only (see PlatformOwnedByAnotherTenantError).
 */
export async function registerPlatform(
  db: LtiDb,
  input: RegisterPlatformInput,
): Promise<{ platformId: string; deploymentIds: string[] }> {
  const inserted = await db
    .insert(ltiPlatforms)
    .values({
      tenantId: input.tenantId,
      issuer: input.issuer,
      clientId: input.clientId,
      jwksUrl: input.jwksUrl,
      authTokenUrl: input.authTokenUrl,
      authLoginUrl: input.authLoginUrl,
      label: input.label ?? null,
      agsEndpoints: input.agsEndpoints ?? [],
    })
    .onConflictDoNothing({ target: [ltiPlatforms.issuer, ltiPlatforms.clientId] })
    .returning({ id: ltiPlatforms.id });

  let platform = inserted[0];
  if (!platform) {
    // Conflict: the pair exists. Update it only inside the caller's tenant;
    // the tenant guard in the WHERE keeps a concurrent cross-tenant caller
    // from ever touching the row.
    const updated = await db
      .update(ltiPlatforms)
      .set({
        jwksUrl: input.jwksUrl,
        authTokenUrl: input.authTokenUrl,
        authLoginUrl: input.authLoginUrl,
        label: input.label ?? null,
        ...(input.agsEndpoints ? { agsEndpoints: input.agsEndpoints } : {}),
      })
      .where(
        and(
          eq(ltiPlatforms.issuer, input.issuer),
          eq(ltiPlatforms.clientId, input.clientId),
          eq(ltiPlatforms.tenantId, input.tenantId),
        ),
      )
      .returning({ id: ltiPlatforms.id });
    platform = updated[0];
    if (!platform) throw new PlatformOwnedByAnotherTenantError();
  }

  const deploymentIds: string[] = [];
  for (const d of input.deployments ?? []) {
    const [row] = await db
      .insert(ltiDeployments)
      .values({
        platformId: platform.id,
        deploymentId: d.deploymentId,
        label: d.label ?? null,
        registered: true,
      })
      .onConflictDoUpdate({
        target: [ltiDeployments.platformId, ltiDeployments.deploymentId],
        set: { label: d.label ?? null, registered: true },
      })
      .returning({ id: ltiDeployments.id });
    deploymentIds.push(row.id);
  }

  return { platformId: platform.id, deploymentIds };
}

export interface UpdatePlatformInput {
  /** Caller's tenant — used as a guard so cross-tenant ids cannot be edited. */
  tenantId: string;
  jwksUrl?: string;
  authTokenUrl?: string;
  authLoginUrl?: string;
  label?: string | null;
  /** Replaces the extra AGS origins when provided. */
  agsEndpoints?: string[];
  /**
   * If provided, replaces the deployment set for the platform. Pass `[]` to
   * remove all deployments. Pass `undefined` to leave deployments untouched.
   */
  deployments?: PlatformDeploymentInput[];
}

/** Raised when the caller tries to mutate a platform that isn't in their tenant. */
export class PlatformNotFoundError extends Error {
  constructor(platformId: string) {
    super(`LTI platform not found in tenant: ${platformId}`);
    this.name = "PlatformNotFoundError";
  }
}

/**
 * Update a platform's mutable fields (JWKS/OAuth URLs, label) and optionally
 * replace its deployment set. Tenant-scoped: throws {@link PlatformNotFoundError}
 * if the row isn't owned by the caller's tenant. Issuer + client_id are
 * immutable — re-register if they change.
 */
export async function updatePlatform(
  db: LtiDb,
  platformId: string,
  input: UpdatePlatformInput,
): Promise<PlatformView> {
  const [existing] = await db
    .select({ id: ltiPlatforms.id, tenantId: ltiPlatforms.tenantId })
    .from(ltiPlatforms)
    .where(eq(ltiPlatforms.id, platformId))
    .limit(1);
  if (existing?.tenantId !== input.tenantId) {
    throw new PlatformNotFoundError(platformId);
  }

  const patch: Record<string, unknown> = {};
  if (typeof input.jwksUrl === "string") patch.jwksUrl = input.jwksUrl;
  if (typeof input.authTokenUrl === "string") patch.authTokenUrl = input.authTokenUrl;
  if (typeof input.authLoginUrl === "string") patch.authLoginUrl = input.authLoginUrl;
  if (input.label !== undefined) patch.label = input.label;
  if (input.agsEndpoints) patch.agsEndpoints = input.agsEndpoints;
  if (Object.keys(patch).length > 0) {
    await db.update(ltiPlatforms).set(patch).where(eq(ltiPlatforms.id, platformId));
  }

  if (input.deployments) {
    await db.delete(ltiDeployments).where(eq(ltiDeployments.platformId, platformId));
    for (const d of input.deployments) {
      if (!d.deploymentId.trim()) continue;
      await db.insert(ltiDeployments).values({
        platformId,
        deploymentId: d.deploymentId,
        label: d.label ?? null,
        registered: true,
      });
    }
  }

  const [view] = await listPlatformsById(db, input.tenantId, platformId);
  if (!view) throw new PlatformNotFoundError(platformId);
  return view;
}

/**
 * Delete a platform (cascades to deployments / contexts / resource links /
 * AGS line items per migration-0045 ON DELETE CASCADE). Tenant-scoped:
 * returns `false` if the row isn't owned by the caller's tenant.
 */
export async function deletePlatform(
  db: LtiDb,
  platformId: string,
  tenantId: string,
): Promise<boolean> {
  const [existing] = await db
    .select({ id: ltiPlatforms.id, tenantId: ltiPlatforms.tenantId })
    .from(ltiPlatforms)
    .where(eq(ltiPlatforms.id, platformId))
    .limit(1);
  if (existing?.tenantId !== tenantId) return false;
  await db.delete(ltiPlatforms).where(eq(ltiPlatforms.id, platformId));
  return true;
}

/** Internal helper — list a single platform as a `PlatformView`. */
async function listPlatformsById(
  db: LtiDb,
  tenantId: string,
  platformId: string,
): Promise<PlatformView[]> {
  const platforms = await db
    .select()
    .from(ltiPlatforms)
    .where(and(eq(ltiPlatforms.tenantId, tenantId), eq(ltiPlatforms.id, platformId)));
  const out: PlatformView[] = [];
  for (const p of platforms) {
    const deployments = await db
      .select({
        id: ltiDeployments.id,
        deploymentId: ltiDeployments.deploymentId,
        label: ltiDeployments.label,
      })
      .from(ltiDeployments)
      .where(eq(ltiDeployments.platformId, p.id));
    out.push({
      id: p.id,
      tenantId: p.tenantId,
      issuer: p.issuer,
      clientId: p.clientId,
      jwksUrl: p.jwksUrl,
      authTokenUrl: p.authTokenUrl,
      authLoginUrl: p.authLoginUrl,
      label: p.label,
      agsEndpoints: Array.isArray(p.agsEndpoints) ? p.agsEndpoints : [],
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
      deployments,
    });
  }
  return out;
}

/** List a tenant's registered platforms with their deployments. */
export async function listPlatforms(db: LtiDb, tenantId: string): Promise<PlatformView[]> {
  const platforms = await db
    .select()
    .from(ltiPlatforms)
    .where(eq(ltiPlatforms.tenantId, tenantId))
    .orderBy(desc(ltiPlatforms.createdAt));

  const views: PlatformView[] = [];
  for (const p of platforms) {
    const deployments = await db
      .select({
        id: ltiDeployments.id,
        deploymentId: ltiDeployments.deploymentId,
        label: ltiDeployments.label,
      })
      .from(ltiDeployments)
      .where(eq(ltiDeployments.platformId, p.id));
    views.push({
      id: p.id,
      tenantId: p.tenantId,
      issuer: p.issuer,
      clientId: p.clientId,
      jwksUrl: p.jwksUrl,
      authTokenUrl: p.authTokenUrl,
      authLoginUrl: p.authLoginUrl,
      label: p.label,
      agsEndpoints: Array.isArray(p.agsEndpoints) ? p.agsEndpoints : [],
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
      deployments,
    });
  }
  return views;
}

/**
 * Resolve the registered platform, then upsert deployment → context →
 * resource-link. Throws {@link UnregisteredPlatformError} when the
 * (issuer, client_id) pair has no lti_platforms row.
 */
export async function persistLaunch(
  db: LtiDb,
  input: LaunchPersistInput,
): Promise<LaunchPersistResult> {
  const [platform] = await db
    .select({ id: ltiPlatforms.id, tenantId: ltiPlatforms.tenantId })
    .from(ltiPlatforms)
    .where(and(eq(ltiPlatforms.issuer, input.issuer), eq(ltiPlatforms.clientId, input.clientId)))
    .limit(1);
  if (!platform) {
    throw new UnregisteredPlatformError(input.issuer, input.clientId);
  }

  const registered = await db
    .select({ deploymentId: ltiDeployments.deploymentId })
    .from(ltiDeployments)
    .where(and(eq(ltiDeployments.platformId, platform.id), eq(ltiDeployments.registered, true)));
  if (registered.length > 0 && !registered.some((d) => d.deploymentId === input.deploymentId)) {
    throw new UnregisteredDeploymentError(input.issuer, input.deploymentId);
  }

  const [deployment] = await db
    .insert(ltiDeployments)
    .values({ platformId: platform.id, deploymentId: input.deploymentId })
    .onConflictDoUpdate({
      target: [ltiDeployments.platformId, ltiDeployments.deploymentId],
      // No-op-style update so the row is always returned even on conflict.
      set: { deploymentId: input.deploymentId },
    })
    .returning({ id: ltiDeployments.id });

  let contextRowId: string | null = null;
  if (input.context?.id) {
    const [ctx] = await db
      .insert(ltiContexts)
      .values({
        deploymentId: deployment.id,
        ltiContextId: input.context.id,
        label: input.context.label ?? null,
        title: input.context.title ?? null,
      })
      .onConflictDoUpdate({
        target: [ltiContexts.deploymentId, ltiContexts.ltiContextId],
        set: { label: input.context.label ?? null, title: input.context.title ?? null },
      })
      .returning({ id: ltiContexts.id });
    contextRowId = ctx.id;
  }

  // A resource link belongs to a context (context_id is NOT NULL), so we can
  // only persist it when the launch carried a context.
  let resourceLinkRowId: string | null = null;
  if (contextRowId && input.resourceLink?.id) {
    const [link] = await db
      .insert(ltiResourceLinks)
      .values({
        contextId: contextRowId,
        resourceLinkId: input.resourceLink.id,
        title: input.resourceLink.title ?? null,
        targetLinkUri: input.targetLinkUri ?? null,
      })
      .onConflictDoUpdate({
        target: [ltiResourceLinks.contextId, ltiResourceLinks.resourceLinkId],
        set: {
          title: input.resourceLink.title ?? null,
          targetLinkUri: input.targetLinkUri ?? null,
        },
      })
      .returning({ id: ltiResourceLinks.id });
    resourceLinkRowId = link.id;
  }

  // NRPS roster: remember which user launched into the context so the
  // memberships endpoint can serve the people AIVO actually knows.
  if (contextRowId && input.user?.sub) {
    await upsertContextMembership(db, contextRowId, input.user);
  }

  return {
    platformId: platform.id,
    tenantId: platform.tenantId ?? null,
    deploymentRowId: deployment.id,
    contextRowId,
    resourceLinkRowId,
  };
}

/**
 * Record (or refresh) an AGS line item under a resource link. There is no
 * unique constraint on lti_ags_lineitems, so we de-dup on
 * (resource_link_id, lineitem_url) by hand. Returns the row id.
 *
 * Called from the score write-back path, where the maximum score is known.
 */
export async function upsertAgsLineitem(
  db: LtiDb,
  input: { resourceLinkRowId: string; lineitemUrl: string; scoreMaximum: number; label?: string },
): Promise<string> {
  const [existing] = await db
    .select({ id: ltiAgsLineitems.id })
    .from(ltiAgsLineitems)
    .where(
      and(
        eq(ltiAgsLineitems.resourceLinkId, input.resourceLinkRowId),
        eq(ltiAgsLineitems.lineitemUrl, input.lineitemUrl),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(ltiAgsLineitems)
      .set({ scoreMaximum: input.scoreMaximum, label: input.label ?? null })
      .where(eq(ltiAgsLineitems.id, existing.id));
    return existing.id;
  }

  const [inserted] = await db
    .insert(ltiAgsLineitems)
    .values({
      resourceLinkId: input.resourceLinkRowId,
      lineitemUrl: input.lineitemUrl,
      scoreMaximum: input.scoreMaximum,
      label: input.label ?? null,
    })
    .returning({ id: ltiAgsLineitems.id });
  return inserted.id;
}

// ───────────────────── OIDC login secrets + NRPS roster ─────────────────────

/** Minimal platform view used by the OIDC login / token endpoints. */
export interface PlatformLookupRecord {
  id: string;
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  /** Extra https origins AGS line items may live on (migration 0340). */
  agsEndpoints?: string[] | null;
}

/**
 * Resolve registered platforms by issuer and/or client_id. The login leg
 * looks up by issuer (client_id optional per IMS §5.1.1); the token endpoint
 * looks up by client_id alone.
 */
export async function findPlatforms(
  db: LtiDb,
  filter: { issuer?: string; clientId?: string },
): Promise<PlatformLookupRecord[]> {
  const clauses = [];
  if (filter.issuer) clauses.push(eq(ltiPlatforms.issuer, filter.issuer));
  if (filter.clientId) clauses.push(eq(ltiPlatforms.clientId, filter.clientId));
  if (clauses.length === 0) return [];
  const rows = await db
    .select({
      id: ltiPlatforms.id,
      tenantId: ltiPlatforms.tenantId,
      issuer: ltiPlatforms.issuer,
      clientId: ltiPlatforms.clientId,
      jwksUrl: ltiPlatforms.jwksUrl,
      authTokenUrl: ltiPlatforms.authTokenUrl,
      authLoginUrl: ltiPlatforms.authLoginUrl,
      agsEndpoints: ltiPlatforms.agsEndpoints,
    })
    .from(ltiPlatforms)
    .where(clauses.length === 1 ? clauses[0] : and(...clauses));
  return rows;
}

export type OidcSecretKind = "nonce" | "state";
export type OidcConsumeStatus = "ok" | "unknown" | "replayed" | "expired";

export interface OidcConsumeResult {
  status: OidcConsumeStatus;
  issuer?: string;
  clientId?: string | null;
}

/**
 * Record a single-use OIDC login secret (nonce or state id). Expired rows
 * are pruned opportunistically here — the table self-cleans without a cron.
 */
export async function issueOidcSecret(
  db: LtiDb,
  input: { kind: OidcSecretKind; value: string; issuer: string; clientId?: string; ttlMs: number },
): Promise<void> {
  // TTL cleanup: drop rows that expired more than an hour ago. Cheap (indexed
  // on expires_at) and keeps the table bounded by ~1h of login traffic.
  await db
    .delete(ltiOidcNonces)
    .where(lt(ltiOidcNonces.expiresAt, new Date(Date.now() - 60 * 60 * 1000)));
  await db
    .insert(ltiOidcNonces)
    .values({
      kind: input.kind,
      value: input.value,
      issuer: input.issuer,
      clientId: input.clientId ?? null,
      expiresAt: new Date(Date.now() + input.ttlMs),
    })
    .onConflictDoNothing();
}

/**
 * Consume a single-use secret atomically. The UPDATE only wins when the row
 * is unconsumed and unexpired, so two concurrent launches can never both
 * pass with the same nonce.
 */
export async function consumeOidcSecret(
  db: LtiDb,
  kind: OidcSecretKind,
  value: string,
): Promise<OidcConsumeResult> {
  const now = new Date();
  const updated = await db
    .update(ltiOidcNonces)
    .set({ consumedAt: now })
    .where(
      and(
        eq(ltiOidcNonces.kind, kind),
        eq(ltiOidcNonces.value, value),
        isNull(ltiOidcNonces.consumedAt),
        gt(ltiOidcNonces.expiresAt, now),
      ),
    )
    .returning({ issuer: ltiOidcNonces.issuer, clientId: ltiOidcNonces.clientId });
  if (updated.length > 0) {
    return { status: "ok", issuer: updated[0].issuer, clientId: updated[0].clientId };
  }
  const [existing] = await db
    .select({
      issuer: ltiOidcNonces.issuer,
      consumedAt: ltiOidcNonces.consumedAt,
      expiresAt: ltiOidcNonces.expiresAt,
    })
    .from(ltiOidcNonces)
    .where(and(eq(ltiOidcNonces.kind, kind), eq(ltiOidcNonces.value, value)))
    .limit(1);
  if (!existing) return { status: "unknown" };
  if (existing.consumedAt) return { status: "replayed", issuer: existing.issuer };
  return { status: "expired", issuer: existing.issuer };
}

/** Upsert a context-roster row for the launching user (NRPS source data). */
export async function upsertContextMembership(
  db: LtiDb,
  contextRowId: string,
  user: LaunchUserInput,
): Promise<void> {
  await db
    .insert(ltiContextMemberships)
    .values({
      contextId: contextRowId,
      ltiUserId: user.sub,
      email: user.email ?? null,
      name: user.name ?? null,
      roles: user.roles ?? [],
      aivoRole: user.aivoRole ?? null,
      lastLaunchAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [ltiContextMemberships.contextId, ltiContextMemberships.ltiUserId],
      set: {
        email: user.email ?? null,
        name: user.name ?? null,
        roles: user.roles ?? [],
        aivoRole: user.aivoRole ?? null,
        lastLaunchAt: new Date(),
      },
    });
}

export interface LtiContextRecord {
  id: string;
  ltiContextId: string;
  label: string | null;
  title: string | null;
  platformId: string;
  tenantId: string;
}

/** Load a persisted context with its owning platform (for NRPS tenant/platform scoping). */
export async function getContextWithPlatform(
  db: LtiDb,
  contextRowId: string,
): Promise<LtiContextRecord | null> {
  const rows = await db
    .select({
      id: ltiContexts.id,
      ltiContextId: ltiContexts.ltiContextId,
      label: ltiContexts.label,
      title: ltiContexts.title,
      platformId: ltiDeployments.platformId,
      tenantId: ltiPlatforms.tenantId,
    })
    .from(ltiContexts)
    .innerJoin(ltiDeployments, eq(ltiContexts.deploymentId, ltiDeployments.id))
    .innerJoin(ltiPlatforms, eq(ltiDeployments.platformId, ltiPlatforms.id))
    .where(eq(ltiContexts.id, contextRowId))
    .limit(1);
  return rows[0] ?? null;
}

export interface ContextMembershipRecord {
  ltiUserId: string;
  email: string | null;
  name: string | null;
  roles: string[];
  aivoRole: string | null;
  lastLaunchAt: string;
}

/** List the persisted roster for a context (NRPS members). */
export async function listContextMemberships(
  db: LtiDb,
  contextRowId: string,
): Promise<ContextMembershipRecord[]> {
  const rows = await db
    .select()
    .from(ltiContextMemberships)
    .where(eq(ltiContextMemberships.contextId, contextRowId));
  return rows.map((r) => ({
    ltiUserId: r.ltiUserId,
    email: r.email,
    name: r.name,
    roles: Array.isArray(r.roles) ? (r.roles as string[]) : [],
    aivoRole: r.aivoRole,
    lastLaunchAt:
      r.lastLaunchAt instanceof Date ? r.lastLaunchAt.toISOString() : String(r.lastLaunchAt),
  }));
}
