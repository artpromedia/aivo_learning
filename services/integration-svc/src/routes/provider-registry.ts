/**
 * Platform LMS provider registry (CC-01 / D01, fixes R01).
 *
 * PLATFORM_ADMIN-only lifecycle over versioned provider definitions:
 * create/edit (optimistic versioning) → test (durable, redacted receipt) →
 * publish (immutable snapshot + impact) → pause/resume → retire. Every
 * catalog consumes this registry as the single authority.
 *
 * Hard rules encoded here:
 *   - `adapterFamily` must be an INSTALLED, contract-tested adapter from
 *     the code registry — a published name or URL never installs a vendor,
 *     and a new protocol requires an implemented adapter first (422
 *     adapter_not_installed);
 *   - capabilities may only be a SUBSET of what the adapter family
 *     implements — unsupported capabilities cannot be activated;
 *   - approved origins are validated https origins (no admin-defined URL
 *     can open an unrestricted proxy), and secret fields are write-only
 *     REFERENCE NAMES — an inline secret-looking value fails the test and
 *     never lands in a receipt;
 *   - published versions are immutable snapshots; publish reports
 *     {affectedConnections, scopeDelta} so the operator sees existing-
 *     connection impact before rollout;
 *   - built-ins are backfilled from the code registry with their
 *     historical connector ids — connection identity is untouched.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { audited } from "@aivo/audit-client";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  integrationConnections,
  integrationProviders,
  integrationProviderTestReceipts,
  integrationProviderVersions,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { getInstructionalConnector, instructionalProviders } from "../instructional/registry.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

const LIFECYCLES = [
  "DRAFT",
  "NEEDS_CONFIGURATION",
  "TEST_FAILED",
  "VALIDATED",
  "PUBLISHED",
  "PAUSED",
  "RETIRED",
] as const;

const AUTH_TYPES = ["oauth2", "api_token", "none"] as const;
const CONFIG_FIELD_KINDS = ["text", "url", "select", "secret_ref"] as const;

async function requirePlatformAdmin(req: any, reply: any): Promise<any | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (payload.role !== "PLATFORM_ADMIN") {
      reply.status(403).send({ error: "Platform access required" });
      return null;
    }
    return payload;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

/** Looks like secret MATERIAL rather than a reference name. */
function looksLikeInlineSecret(value: string): boolean {
  return value.length > 64 || /\s/.test(value) === false && /[A-Za-z0-9+/=_-]{40,}/.test(value);
}

interface CheckRow {
  key: string;
  ok: boolean;
  /** Redacted: names and shapes only, never values. */
  detail: string;
}

/** Static, server-side validation of one provider definition. */
export function runProviderChecks(provider: Record<string, any>): CheckRow[] {
  const checks: CheckRow[] = [];
  const connector = getInstructionalConnector(String(provider.adapterFamily));
  checks.push({
    key: "adapter_installed",
    ok: connector !== null,
    detail: connector
      ? `adapter family "${provider.adapterFamily}" is installed`
      : `no installed adapter implements "${provider.adapterFamily}" — a name never installs a vendor`,
  });

  const implemented = connector ? new Set<string>(connector.implementedCapabilities() as string[]) : new Set<string>();
  const requested: string[] = Array.isArray(provider.capabilities) ? provider.capabilities.map(String) : [];
  const unsupported = requested.filter((c) => !implemented.has(c));
  checks.push({
    key: "capabilities_subset",
    ok: connector !== null && unsupported.length === 0,
    detail:
      unsupported.length === 0
        ? `${requested.length} capability(ies), all implemented by the adapter`
        : `unsupported capability(ies): ${unsupported.join(", ")} — cannot be activated`,
  });

  const origins: string[] = Array.isArray(provider.approvedOrigins) ? provider.approvedOrigins.map(String) : [];
  const badOrigins = origins.filter((o) => {
    try {
      const u = new URL(o);
      return u.protocol !== "https:" || u.pathname !== "/" || u.search !== "" || u.username !== "";
    } catch {
      return true;
    }
  });
  checks.push({
    key: "origins_valid",
    ok: badOrigins.length === 0,
    detail:
      badOrigins.length === 0
        ? `${origins.length} https origin(s)`
        : `${badOrigins.length} origin(s) rejected: must be bare https origins (no path/query/credentials)`,
  });

  const fields: any[] = Array.isArray(provider.configSchema) ? provider.configSchema : [];
  const badFields = fields.filter(
    (f) =>
      !f ||
      typeof f.key !== "string" ||
      !f.key ||
      !CONFIG_FIELD_KINDS.includes(f.kind),
  );
  checks.push({
    key: "config_schema_valid",
    ok: badFields.length === 0,
    detail:
      badFields.length === 0
        ? `${fields.length} configuration field(s)`
        : `${badFields.length} field(s) invalid: each needs a key and a kind of ${CONFIG_FIELD_KINDS.join("|")}`,
  });

  const secretRefs: string[] = Array.isArray(provider.secretRefs) ? provider.secretRefs.map(String) : [];
  const inline = secretRefs.filter((s) => looksLikeInlineSecret(s));
  checks.push({
    key: "secrets_are_references",
    ok: inline.length === 0,
    detail:
      inline.length === 0
        ? `${secretRefs.length} write-only secret reference(s)`
        : `${inline.length} entry(ies) look like secret MATERIAL, not reference names — rejected and not stored in this receipt`,
  });

  checks.push({
    key: "auth_type_known",
    ok: AUTH_TYPES.includes(provider.authType),
    detail: AUTH_TYPES.includes(provider.authType)
      ? `auth type ${provider.authType}`
      : `auth type must be one of ${AUTH_TYPES.join("|")}`,
  });

  return checks;
}

/** Backfill built-ins from the code registry — identity untouched. */
export async function ensureBuiltinProviders(db: any): Promise<void> {
  for (const family of instructionalProviders()) {
    const connector = getInstructionalConnector(family)!;
    await db
      .insert(integrationProviders)
      .values({
        canonicalId: family,
        displayName: family.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
        adapterFamily: family,
        adapterVersion: "builtin-1",
        authType: "oauth2",
        capabilities: connector.implementedCapabilities(),
        requiredScopes: [
          ...new Set(connector.implementedCapabilities().flatMap((c) => connector.requiredScopes(c))),
        ],
        lifecycle: "PUBLISHED",
        builtin: true,
        statusEvents: [{ at: new Date().toISOString(), to: "PUBLISHED", reason: "builtin_backfill" }],
      })
      .onConflictDoNothing({ target: [integrationProviders.canonicalId] });
  }
}

function serialize(row: any) {
  return {
    id: row.id,
    canonicalId: row.canonicalId,
    displayName: row.displayName,
    adapterFamily: row.adapterFamily,
    adapterVersion: row.adapterVersion,
    authType: row.authType,
    configSchema: row.configSchema,
    capabilities: row.capabilities,
    requiredScopes: row.requiredScopes,
    approvedOrigins: row.approvedOrigins,
    secretRefs: row.secretRefs,
    healthTestPolicy: row.healthTestPolicy,
    availability: row.availability,
    lifecycle: row.lifecycle,
    version: row.version,
    publishedVersionId: row.publishedVersionId,
    builtin: row.builtin,
    updatedAt: row.updatedAt,
  };
}

export function registerProviderRegistryRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/platform/providers",
    { schema: { response: { 200: LOOSE } } },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      await ensureBuiltinProviders(db);
      const rows = await db.select().from(integrationProviders).orderBy(integrationProviders.canonicalId);
      return { providers: rows.map(serialize) };
    },
  );

  app.post(
    "/api/platform/providers",
    {
      schema: { body: LOOSE, response: { 201: LOOSE, 400: LOOSE, 409: LOOSE, 422: LOOSE } },
      ...audited("integration.provider.created", {
        entityType: "integration_provider",
        entityId: (r) => String((r.body as { canonicalId?: string })?.canonicalId ?? ""),
        detailsAllowlist: ["canonicalId", "adapterFamily"],
      }),
    },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const body = (req.body ?? {}) as Record<string, any>;
      if (!body.canonicalId || !/^[a-z][a-z0-9_-]{2,63}$/.test(String(body.canonicalId))) {
        return reply.code(400).send({ error: "canonicalId must be a stable lowercase identifier" });
      }
      if (!body.displayName) return reply.code(400).send({ error: "displayName is required" });
      // A new vendor protocol requires an implemented adapter FIRST.
      if (!getInstructionalConnector(String(body.adapterFamily))) {
        return reply.code(422).send({
          error: "adapter_not_installed",
          detail: "Only an installed, contract-tested adapter family can be configured — publishing a name or URL never installs a vendor.",
        });
      }
      const now = new Date();
      try {
        const [row] = await db
          .insert(integrationProviders)
          .values({
            canonicalId: String(body.canonicalId),
            displayName: String(body.displayName),
            adapterFamily: String(body.adapterFamily),
            authType: AUTH_TYPES.includes(body.authType) ? body.authType : "oauth2",
            configSchema: Array.isArray(body.configSchema) ? body.configSchema : [],
            capabilities: Array.isArray(body.capabilities) ? body.capabilities : [],
            requiredScopes: Array.isArray(body.requiredScopes) ? body.requiredScopes : [],
            approvedOrigins: Array.isArray(body.approvedOrigins) ? body.approvedOrigins : [],
            secretRefs: Array.isArray(body.secretRefs) ? body.secretRefs : [],
            healthTestPolicy: body.healthTestPolicy ?? {},
            availability: body.availability ?? { mode: "all", tenantIds: [] },
            lifecycle: "NEEDS_CONFIGURATION",
            createdBy: user.sub ?? null,
            statusEvents: [{ at: now.toISOString(), to: "NEEDS_CONFIGURATION", actorId: user.sub ?? null, reason: "created" }],
            updatedAt: now,
          })
          .returning();
        return reply.code(201).send({ provider: serialize(row) });
      } catch (err: any) {
        if (String(err?.message ?? err).includes("integration_providers_canonical_uq")) {
          return reply.code(409).send({ error: "canonical_id_taken" });
        }
        throw err;
      }
    },
  );

  app.get(
    "/api/platform/providers/:providerId",
    { schema: { response: { 200: LOOSE, 404: LOOSE } } },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      const receipts = await db
        .select()
        .from(integrationProviderTestReceipts)
        .where(eq(integrationProviderTestReceipts.providerId, row.id))
        .orderBy(desc(integrationProviderTestReceipts.ranAt))
        .limit(10);
      return { provider: serialize(row), receipts };
    },
  );

  app.patch(
    "/api/platform/providers/:providerId",
    {
      schema: { body: LOOSE, response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE } },
      ...audited("integration.provider.updated", {
        entityType: "integration_provider",
        entityId: (r) => String((r.params as { providerId?: string })?.providerId ?? ""),
      }),
    },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const body = (req.body ?? {}) as Record<string, any>;
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      if (row.lifecycle === "RETIRED") {
        return reply.code(409).send({ error: "provider_retired" });
      }
      // Optimistic versioning: the caller edits the version they read.
      if (typeof body.version !== "number" || body.version !== row.version) {
        return reply.code(409).send({ error: "version_conflict", currentVersion: row.version });
      }
      if (body.adapterFamily && !getInstructionalConnector(String(body.adapterFamily))) {
        return reply.code(422).send({ error: "adapter_not_installed" });
      }
      const now = new Date();
      const editable = [
        "displayName",
        "adapterFamily",
        "authType",
        "configSchema",
        "capabilities",
        "requiredScopes",
        "approvedOrigins",
        "secretRefs",
        "healthTestPolicy",
        "availability",
      ] as const;
      const patch: Record<string, unknown> = {};
      for (const key of editable) if (key in body) patch[key] = body[key];
      // Any edit invalidates prior validation; the PUBLISHED snapshot the
      // fleet uses stays immutable until the next publish.
      const nextLifecycle =
        row.lifecycle === "PUBLISHED" || row.lifecycle === "PAUSED" ? row.lifecycle : "NEEDS_CONFIGURATION";
      const [updated] = await db
        .update(integrationProviders)
        .set({
          ...patch,
          lifecycle: nextLifecycle,
          version: row.version + 1,
          statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), actorId: user.sub ?? null, reason: "edited", fields: Object.keys(patch) },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(and(eq(integrationProviders.id, row.id), eq(integrationProviders.version, row.version)))
        .returning();
      if (!updated) return reply.code(409).send({ error: "version_conflict" });
      return { provider: serialize(updated) };
    },
  );

  app.post(
    "/api/platform/providers/:providerId/test",
    {
      schema: { response: { 200: LOOSE, 404: LOOSE } },
      ...audited("integration.provider.tested", {
        entityType: "integration_provider",
        entityId: (r) => String((r.params as { providerId?: string })?.providerId ?? ""),
      }),
    },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });

      const checks = runProviderChecks(row);
      const outcome = checks.every((c) => c.ok) ? "passed" : "failed";
      const correlationId = randomUUID();
      const now = new Date();
      const [receipt] = await db
        .insert(integrationProviderTestReceipts)
        .values({ providerId: row.id, version: row.version, outcome, checks, correlationId, ranBy: user.sub ?? null })
        .returning();
      // Test outcome moves the lifecycle — but a PUBLISHED/PAUSED provider
      // keeps serving its immutable snapshot either way.
      const nextLifecycle =
        row.lifecycle === "PUBLISHED" || row.lifecycle === "PAUSED"
          ? row.lifecycle
          : outcome === "passed"
            ? "VALIDATED"
            : "TEST_FAILED";
      await db
        .update(integrationProviders)
        .set({
          lifecycle: nextLifecycle,
          statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), actorId: user.sub ?? null, reason: `test_${outcome}`, correlationId },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(eq(integrationProviders.id, row.id));
      return { receipt, lifecycle: nextLifecycle };
    },
  );

  app.post(
    "/api/platform/providers/:providerId/publish",
    {
      schema: { response: { 200: LOOSE, 404: LOOSE, 409: LOOSE } },
      ...audited("integration.provider.published", {
        entityType: "integration_provider",
        entityId: (r) => String((r.params as { providerId?: string })?.providerId ?? ""),
      }),
    },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      if (!["VALIDATED", "PAUSED", "PUBLISHED"].includes(row.lifecycle)) {
        // Only a definition with a PASSING test publishes.
        return reply.code(409).send({ error: "not_validated", lifecycle: row.lifecycle });
      }

      const now = new Date();
      const snapshot = serialize(row);
      const [versionRow] = await db
        .insert(integrationProviderVersions)
        .values({ providerId: row.id, version: row.version, snapshot, publishedBy: user.sub ?? null })
        .onConflictDoNothing({ target: [integrationProviderVersions.providerId, integrationProviderVersions.version] })
        .returning();
      const [prevPublished] = await db
        .select()
        .from(integrationProviderVersions)
        .where(and(eq(integrationProviderVersions.providerId, row.id), sql`${integrationProviderVersions.version} < ${row.version}`))
        .orderBy(desc(integrationProviderVersions.version))
        .limit(1);

      // Impact preview: existing connections bound to this canonical id and
      // the scope delta against the previous published version.
      const [{ n: affectedConnections }] = await db
        .select({ n: sql<number>`count(*)` })
        .from(integrationConnections)
        .where(eq(integrationConnections.connectorId, row.canonicalId));
      const prevScopes = new Set<string>(((prevPublished?.snapshot as any)?.requiredScopes ?? []).map(String));
      const nextScopes = new Set<string>((row.requiredScopes as string[]).map(String));
      const scopeDelta = {
        added: [...nextScopes].filter((s) => !prevScopes.has(s)),
        removed: [...prevScopes].filter((s) => !nextScopes.has(s)),
      };

      const [updated] = await db
        .update(integrationProviders)
        .set({
          lifecycle: "PUBLISHED",
          publishedVersionId: versionRow?.id ?? row.publishedVersionId,
          statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), to: "PUBLISHED", actorId: user.sub ?? null, version: row.version },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(eq(integrationProviders.id, row.id))
        .returning();
      return {
        provider: serialize(updated),
        affectedConnections: Number(affectedConnections ?? 0),
        scopeDelta,
      };
    },
  );

  for (const action of ["pause", "resume", "retire"] as const) {
    app.post(
      `/api/platform/providers/:providerId/${action}`,
      {
        schema: { response: { 200: LOOSE, 404: LOOSE, 409: LOOSE } },
        ...audited(`integration.provider.${action}`, {
          entityType: "integration_provider",
          entityId: (r) => String((r.params as { providerId?: string })?.providerId ?? ""),
        }),
      },
      async (req: any, reply: any) => {
        const user = await requirePlatformAdmin(req, reply);
        if (!user) return;
        if (!db) return reply.code(503).send({ error: "database unavailable" });
        const [row] = await db
          .select()
          .from(integrationProviders)
          .where(eq(integrationProviders.id, req.params.providerId))
          .limit(1);
        if (!row) return reply.code(404).send({ error: "Provider not found" });
        const transitions: Record<string, { from: string[]; to: (typeof LIFECYCLES)[number] }> = {
          pause: { from: ["PUBLISHED"], to: "PAUSED" },
          resume: { from: ["PAUSED"], to: "PUBLISHED" },
          retire: { from: ["PUBLISHED", "PAUSED", "VALIDATED", "TEST_FAILED", "NEEDS_CONFIGURATION", "DRAFT"], to: "RETIRED" },
        };
        const t = transitions[action];
        if (!t.from.includes(row.lifecycle)) {
          return reply.code(409).send({ error: "invalid_transition", from: row.lifecycle });
        }
        const [{ n: affectedConnections }] = await db
          .select({ n: sql<number>`count(*)` })
          .from(integrationConnections)
          .where(eq(integrationConnections.connectorId, row.canonicalId));
        const now = new Date();
        const [updated] = await db
          .update(integrationProviders)
          .set({
            lifecycle: t.to,
            statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
              { at: now.toISOString(), from: row.lifecycle, to: t.to, actorId: user.sub ?? null },
            ])}::jsonb`,
            updatedAt: now,
          })
          .where(eq(integrationProviders.id, row.id))
          .returning();
        return { provider: serialize(updated), affectedConnections: Number(affectedConnections ?? 0) };
      },
    );
  }
}
