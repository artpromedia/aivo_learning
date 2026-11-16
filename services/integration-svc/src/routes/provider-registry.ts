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
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  integrationConnections,
  integrationProviders,
  integrationProviderTestReceipts,
  integrationProviderVersions,
  integrationSyncLogs,
  OperationConflictError,
  operationDisplayNames,
  runAdminOperation,
  toOperationReceiptWire,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import {
  builtinProviderDefinitions,
  implementedCapabilitiesForFamily,
  isInstalledAdapterFamily,
  redactSecretRefs,
} from "../lib/provider-policy.js";
import { integrationRouteLog } from "../lib/route-log.js";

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
  return value.length > 64 || (/\s/.test(value) === false && /[A-Za-z0-9+/=_-]{40,}/.test(value));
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
  const family = String(provider.adapterFamily);
  const installed = isInstalledAdapterFamily(family);
  checks.push({
    key: "adapter_installed",
    ok: installed,
    detail: installed
      ? `adapter family "${provider.adapterFamily}" is installed`
      : `no installed adapter implements "${provider.adapterFamily}" — a name never installs a vendor`,
  });

  const implemented = new Set<string>(implementedCapabilitiesForFamily(family));
  const requested: string[] = Array.isArray(provider.capabilities) ? provider.capabilities.map(String) : [];
  const unsupported = requested.filter((c) => !implemented.has(c));
  checks.push({
    key: "capabilities_subset",
    ok: installed && unsupported.length === 0,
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
  const now = new Date();
  for (const def of builtinProviderDefinitions()) {
    await db
      .insert(integrationProviders)
      .values({
        canonicalId: def.canonicalId,
        displayName: def.displayName,
        adapterFamily: def.adapterFamily,
        adapterVersion: def.adapterVersion,
        authType: def.authType,
        capabilities: def.capabilities,
        requiredScopes: def.requiredScopes,
        approvedOrigins: def.approvedOrigins,
        lifecycle: "PUBLISHED",
        builtin: true,
        statusEvents: [{ at: now.toISOString(), to: "PUBLISHED", reason: "builtin_backfill" }],
      })
      .onConflictDoNothing({ target: [integrationProviders.canonicalId] });

    const [row] = await db
      .select()
      .from(integrationProviders)
      .where(eq(integrationProviders.canonicalId, def.canonicalId))
      .limit(1);
    if (row && row.lifecycle === "PUBLISHED" && !row.publishedVersionId) {
      const snapshot = buildSnapshot(row);
      await db
        .insert(integrationProviderVersions)
        .values({
          providerId: row.id,
          version: row.version,
          snapshot,
          publishedBy: null,
        })
        .onConflictDoNothing({ target: [integrationProviderVersions.providerId, integrationProviderVersions.version] });
      const [ver] = await db
        .select()
        .from(integrationProviderVersions)
        .where(and(eq(integrationProviderVersions.providerId, row.id), eq(integrationProviderVersions.version, row.version)))
        .limit(1);
      if (ver) {
        await db
          .update(integrationProviders)
          .set({ publishedVersionId: ver.id })
          .where(and(eq(integrationProviders.id, row.id), sql`${integrationProviders.publishedVersionId} IS NULL`));
      }
    }
  }
}

function buildSnapshot(row: any) {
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
    ...redactSecretRefs(row.secretRefs),
    healthTestPolicy: row.healthTestPolicy,
    availability: row.availability,
    lifecycle: row.lifecycle,
    version: row.version,
    publishedVersionId: row.publishedVersionId,
    builtin: row.builtin,
    updatedAt: row.updatedAt,
  };
}

function serialize(
  row: any,
  opts: { activeVersion?: any | null; draftValidated?: boolean } = {},
) {
  const redaction = redactSecretRefs(row.secretRefs);
  const activeSnap = opts.activeVersion?.snapshot as Record<string, any> | undefined;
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
    ...redaction,
    healthTestPolicy: row.healthTestPolicy,
    availability: row.availability,
    lifecycle: row.lifecycle,
    version: row.version,
    publishedVersionId: row.publishedVersionId,
    publishedVersion: opts.activeVersion?.version ?? null,
    activeSnapshot: activeSnap
      ? {
          version: opts.activeVersion.version,
          publishedAt: opts.activeVersion.publishedAt,
          displayName: activeSnap.displayName ?? row.displayName,
          capabilities: Array.isArray(activeSnap.capabilities) ? activeSnap.capabilities : [],
          requiredScopes: Array.isArray(activeSnap.requiredScopes) ? activeSnap.requiredScopes : [],
          approvedOrigins: Array.isArray(activeSnap.approvedOrigins) ? activeSnap.approvedOrigins : [],
          availability: activeSnap.availability ?? { mode: "all", tenantIds: [] },
        }
      : null,
    draftValidated:
      opts.draftValidated ??
      row.lifecycle === "VALIDATED",
    draftHasUnpublishedChanges:
      opts.activeVersion != null && Number(row.version) > Number(opts.activeVersion.version),
    builtin: row.builtin,
    updatedAt: row.updatedAt,
  };
}

/** HIGH_RISK_OPERATIONS scope for provider create/publish (@aivo/security). */
const PROVIDER_STEP_UP = { scope: "config:update" as const };

/** Typed step-up refusal: the console exchanges `operation` for a grant. */
function stepUpRequired(reply: any, operation: "integration.provider.create" | "integration.provider.publish") {
  return reply.code(401).send({
    error: "step_up_required",
    code: "step_up_required",
    scope: PROVIDER_STEP_UP.scope,
    operation,
  });
}

/** Optional operator `reason` / `reference` recorded on the receipt and audit. */
function parseNote(
  body: Record<string, unknown>,
): { reason: string | null; reference: string | null } | { error: string; code: string } {
  const str = (v: unknown, max: number, field: string) => {
    if (v === undefined || v === null) return { ok: true as const, value: null };
    if (typeof v !== "string" || v.trim().length > max) {
      return { ok: false as const, error: `${field} must be a string of at most ${max} characters` };
    }
    return { ok: true as const, value: v.trim() || null };
  };
  const reason = str(body.reason, 1000, "reason");
  if (!reason.ok) return { error: reason.error, code: "invalid_reason" };
  const reference = str(body.reference, 128, "reference");
  if (!reference.ok) return { error: reference.error, code: "invalid_reference" };
  return { reason: reason.value, reference: reference.value };
}

/** True when `err` (or a wrapped cause) names the given constraint. */
function causeIs(err: unknown, constraint: string): boolean {
  let cursor: any = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if (cursor.constraint_name === constraint || cursor.constraint === constraint) return true;
    cursor = cursor.cause;
  }
  return false;
}

/** Idempotency-Key header, bounded to the column width. */
function idempotencyKeyOf(req: any): string | null {
  const raw = req.headers?.["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

const temporarilyUnavailable = (extra: Record<string, unknown> = {}) => ({
  error: "temporarily_unavailable",
  code: "temporarily_unavailable",
  retryable: true,
  ...extra,
});

interface ProviderMutation {
  row: any;
  resourceId: string;
  resourceName: string;
  body: Record<string, unknown>;
  auditDetails: Record<string, unknown>;
  diff?: { field: string; before: string | null; after: string | null }[];
}

function diffSets(prev: unknown, next: unknown): { added: string[]; removed: string[] } {
  const prevSet = new Set(Array.isArray(prev) ? prev.map(String) : []);
  const nextSet = new Set(Array.isArray(next) ? next.map(String) : []);
  return {
    added: [...nextSet].filter((s) => !prevSet.has(s)),
    removed: [...prevSet].filter((s) => !nextSet.has(s)),
  };
}

export function registerProviderRegistryRoutes(app: FastifyInstance, db: any): void {
  /**
   * Provider create/publish/rollback run through @aivo/db runAdminOperation
   * (redesign addendum C2): the registry write, a hash-chained
   * admin_audit_log row and the operation_receipts row commit in ONE
   * transaction on the platform database — an audit failure rolls the
   * write back and answers 503. Platform-scoped (tenant_id NULL); the
   * receipt is re-readable at admin-svc's platform receipt read. The
   * `audited()` hook still emits the asynchronous audit-svc event as before.
   */
  async function runProviderOperation(
    req: any,
    reply: any,
    user: any,
    spec: {
      capability: "integration.provider.create" | "integration.provider.publish";
      actionLabel: string;
      auditAction: string;
      note: { reason: string | null; reference: string | null };
      status: number;
      idempotencyRoute: string;
      mutate: (tx: any) => Promise<ProviderMutation>;
    },
  ) {
    const actor = { id: String(user.sub), role: String(user.role), name: user.name ?? null, email: user.email ?? null };
    const names = await operationDisplayNames(db, actor, null);
    const bodyOf = (m: ProviderMutation, operation: any, receipt: any) => ({
      ...m.body,
      operation,
      receipt: toOperationReceiptWire(receipt, {
        actorDisplayName: names.actor,
        receiptPath: operation.receiptPath,
      }),
    });
    let out;
    try {
      out = await runAdminOperation<ProviderMutation>(db, {
        actor,
        tenantId: null,
        capability: spec.capability,
        resourceType: "integration_provider",
        resourceIdOf: (m) => m.resourceId,
        resourceNameOf: (m) => m.resourceName,
        sourceService: "integration-svc",
        reason: spec.note.reason,
        reference: spec.note.reference,
        receiptPath: (id) => `/api/admin-svc/platform/receipts/${id}`,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers?.["user-agent"] as string) || null,
        mutate: spec.mutate,
        audit: (m) => ({
          action: spec.auditAction,
          details: { ...m.auditDetails, reason: spec.note.reason, reference: spec.note.reference },
        }),
        receipt: (m) => ({ actionLabel: spec.actionLabel, resourceName: m.resourceName, diff: m.diff ?? [] }),
        idempotency: {
          route: spec.idempotencyRoute,
          key: idempotencyKeyOf(req),
          response: (m, operation, receipt) => ({ status: spec.status, body: bodyOf(m, operation, receipt) }),
        },
      });
    } catch (err) {
      if (err instanceof OperationConflictError) {
        return reply.code(409).send({ error: "conflict", ...err.details });
      }
      integrationRouteLog.logger.error({ err }, "provider registry write failed");
      return reply.code(503).send(temporarilyUnavailable({ persisted: false }));
    }
    if (out.replayed) {
      const replay = out.body as { operation?: object };
      return reply
        .code(out.status)
        .send(replay?.operation ? { ...replay, operation: { ...replay.operation, replayed: true } } : replay);
    }
    return reply.code(spec.status).send(bodyOf(out.result, out.operation, out.receipt));
  }

  async function computePreflight(executor: any, row: any) {
    const versionRow = row.publishedVersionId
      ? (
          await executor
            .select()
            .from(integrationProviderVersions)
            .where(eq(integrationProviderVersions.id, row.publishedVersionId))
            .limit(1)
        )[0] ?? null
      : null;

    const conns: Array<{ id: string; status: string }> = await executor
      .select({ id: integrationConnections.id, status: integrationConnections.status })
      .from(integrationConnections)
      .where(eq(integrationConnections.connectorId, row.canonicalId));

    const statusBreakdown: Record<string, number> = {};
    for (const c of conns) {
      const s = String(c.status);
      statusBreakdown[s] = (statusBreakdown[s] ?? 0) + 1;
    }

    let pendingSyncJobs = 0;
    if (conns.length > 0) {
      const [{ n: pending }] = await executor
        .select({ n: sql<number>`count(*)` })
        .from(integrationSyncLogs)
        .where(
          and(
            inArray(
              integrationSyncLogs.connectionId,
              conns.map((c) => c.id),
            ),
            inArray(integrationSyncLogs.status, ["pending", "running"]),
          ),
        );
      pendingSyncJobs = Number(pending ?? 0);
    }

    const prevSnap = (versionRow?.snapshot as Record<string, any> | undefined) ?? null;
    const scopeDelta = diffSets(prevSnap?.requiredScopes ?? [], row.requiredScopes);
    const capabilityDelta = diffSets(prevSnap?.capabilities ?? [], row.capabilities);
    const originsDelta = diffSets(prevSnap?.approvedOrigins ?? [], row.approvedOrigins);

    const [passingReceipt] = await executor
      .select({ id: integrationProviderTestReceipts.id })
      .from(integrationProviderTestReceipts)
      .where(
        and(
          eq(integrationProviderTestReceipts.providerId, row.id),
          eq(integrationProviderTestReceipts.version, row.version),
          eq(integrationProviderTestReceipts.outcome, "passed"),
        ),
      )
      .limit(1);

    const activeCount = (statusBreakdown.active ?? 0) + (statusBreakdown.authorized ?? 0) + (statusBreakdown.syncing ?? 0);
    return {
      providerId: row.id,
      canonicalId: row.canonicalId,
      lifecycle: row.lifecycle,
      currentVersion: row.version,
      publishedVersion: versionRow?.version ?? null,
      draftValidated: Boolean(passingReceipt),
      affectedConnections: conns.length,
      connectionStatuses: statusBreakdown,
      pendingSyncJobs,
      scopeDelta,
      capabilityDelta,
      originsDelta,
      reauthorizationRequired: scopeDelta.added.length > 0 && activeCount > 0,
    };
  }

  app.get(
    "/api/platform/providers",
    { schema: { response: { 200: LOOSE } } },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      await ensureBuiltinProviders(db);
      const rows = await db.select().from(integrationProviders).orderBy(integrationProviders.canonicalId);
      const versionIds = rows
        .map((r: any) => r.publishedVersionId)
        .filter((id: any): id is string => typeof id === "string" && id.length > 0);
      const versionMap = new Map<string, any>();
      if (versionIds.length > 0) {
        const versions = await db
          .select()
          .from(integrationProviderVersions)
          .where(inArray(integrationProviderVersions.id, versionIds));
        for (const v of versions) versionMap.set(String(v.id), v);
      }
      const passedReceipts = rows.length > 0
        ? await db
            .select({
              providerId: integrationProviderTestReceipts.providerId,
              version: integrationProviderTestReceipts.version,
            })
            .from(integrationProviderTestReceipts)
            .where(
              and(
                inArray(
                  integrationProviderTestReceipts.providerId,
                  rows.map((r: any) => r.id),
                ),
                eq(integrationProviderTestReceipts.outcome, "passed"),
              ),
            )
        : [];
      const validatedKeys = new Set(passedReceipts.map((r: any) => `${r.providerId}:${r.version}`));
      return {
        providers: rows.map((r: any) =>
          serialize(r, {
            activeVersion: r.publishedVersionId ? (versionMap.get(String(r.publishedVersionId)) ?? null) : null,
            draftValidated:
              r.lifecycle === "VALIDATED" ||
              validatedKeys.has(`${r.id}:${r.version}`),
          }),
        ),
      };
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
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      const body = (req.body ?? {}) as Record<string, any>;
      if (!body.canonicalId || !/^[a-z][a-z0-9_-]{2,63}$/.test(String(body.canonicalId))) {
        return reply.code(400).send({ error: "canonicalId must be a stable lowercase identifier" });
      }
      if (!body.displayName) return reply.code(400).send({ error: "displayName is required" });
      // A new vendor protocol requires an implemented adapter FIRST.
      if (!isInstalledAdapterFamily(String(body.adapterFamily))) {
        return reply.code(422).send({
          error: "adapter_not_installed",
          detail: "Only an installed, contract-tested adapter family can be configured — publishing a name or URL never installs a vendor.",
        });
      }
      const note = parseNote(body);
      if ("error" in note) return reply.code(400).send(note);

      // Addendum C3: a fresh step-up grant, verified server-side, AFTER
      // validation (a typo never burns a grant) and BEFORE any write.
      if (!(await verifyStepUpViaIdentity(req.headers, user, PROVIDER_STEP_UP.scope))) {
        return stepUpRequired(reply, "integration.provider.create");
      }

      const now = new Date();
      return runProviderOperation(req, reply, user, {
        capability: "integration.provider.create",
        actionLabel: "Create LMS provider",
        auditAction: "integration.provider.created",
        note,
        status: 201,
        idempotencyRoute: "integration.providers.create",
        mutate: async (tx) => {
          try {
            // A duplicate canonical id aborts the whole operation (nothing
            // is written) and is mapped to the existing 409 below.
            const [row] = await tx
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
            return {
              row,
              resourceId: row.id,
              resourceName: row.displayName,
              body: { provider: serialize(row, { draftValidated: false }) },
              auditDetails: { canonicalId: row.canonicalId, adapterFamily: row.adapterFamily },
            };
          } catch (err: any) {
            if (String(err?.message ?? err).includes("integration_providers_canonical_uq") || causeIs(err, "integration_providers_canonical_uq")) {
              throw new OperationConflictError("canonical id taken", { error: "canonical_id_taken", code: "canonical_id_taken" });
            }
            throw err;
          }
        },
      });
    },
  );

  app.get(
    "/api/platform/providers/:providerId",
    { schema: { response: { 200: LOOSE, 404: LOOSE } } },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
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
      const versions = await db
        .select()
        .from(integrationProviderVersions)
        .where(eq(integrationProviderVersions.providerId, row.id))
        .orderBy(desc(integrationProviderVersions.version))
        .limit(20);
      const activeVersion = row.publishedVersionId
        ? versions.find((v: any) => String(v.id) === String(row.publishedVersionId)) ?? null
        : null;
      const draftValidated =
        row.lifecycle === "VALIDATED" ||
        receipts.some((rec: any) => rec.outcome === "passed" && Number(rec.version) === Number(row.version));
      return {
        provider: serialize(row, { activeVersion, draftValidated }),
        receipts,
        versions: versions.map((v: any) => ({
          id: v.id,
          version: v.version,
          publishedBy: v.publishedBy,
          publishedAt: v.publishedAt,
          capabilities: Array.isArray((v.snapshot as any)?.capabilities) ? (v.snapshot as any).capabilities : [],
          requiredScopes: Array.isArray((v.snapshot as any)?.requiredScopes) ? (v.snapshot as any).requiredScopes : [],
          approvedOrigins: Array.isArray((v.snapshot as any)?.approvedOrigins) ? (v.snapshot as any).approvedOrigins : [],
        })),
      };
    },
  );

  app.get(
    "/api/platform/providers/:providerId/preflight",
    { schema: { response: { 200: LOOSE, 404: LOOSE } } },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      return computePreflight(db, row);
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
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      const body = (req.body ?? {}) as Record<string, any>;
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      if (row.lifecycle === "RETIRED") {
        return reply.code(409).send({ error: "provider_retired", code: "provider_retired" });
      }
      // Optimistic versioning: the caller edits the version they read.
      if (typeof body.version !== "number" || body.version !== row.version) {
        return reply.code(409).send({ error: "version_conflict", code: "version_conflict", currentVersion: row.version });
      }
      if (body.adapterFamily && !isInstalledAdapterFamily(String(body.adapterFamily))) {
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
      // fleet uses stays immutable on publishedVersionId until the next publish.
      const nextLifecycle =
        row.lifecycle === "PUBLISHED" || row.lifecycle === "PAUSED" ? row.lifecycle : "NEEDS_CONFIGURATION";
      const [updated] = await db
        .update(integrationProviders)
        .set({
          ...patch,
          lifecycle: nextLifecycle,
          version: row.version + 1,
          statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
            {
              at: now.toISOString(),
              actorId: user.sub ?? null,
              reason: "edited",
              draftStale: row.lifecycle === "PUBLISHED" || row.lifecycle === "PAUSED",
              fields: Object.keys(patch),
            },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(and(eq(integrationProviders.id, row.id), eq(integrationProviders.version, row.version)))
        .returning();
      if (!updated) return reply.code(409).send({ error: "version_conflict", code: "version_conflict" });
      const activeVersion = updated.publishedVersionId
        ? (
            await db
              .select()
              .from(integrationProviderVersions)
              .where(eq(integrationProviderVersions.id, updated.publishedVersionId))
              .limit(1)
          )[0] ?? null
        : null;
      return { provider: serialize(updated, { activeVersion, draftValidated: false }) };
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
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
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
      return {
        receipt,
        lifecycle: nextLifecycle,
        mode: "static",
        connectivityProbed: false,
      };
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
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      if (!["VALIDATED", "PAUSED", "PUBLISHED"].includes(row.lifecycle)) {
        // Only a definition with a PASSING test publishes.
        return reply.code(409).send({ error: "not_validated", code: "not_validated", lifecycle: row.lifecycle });
      }
      const [preCheckReceipt] = await db
        .select({ id: integrationProviderTestReceipts.id })
        .from(integrationProviderTestReceipts)
        .where(
          and(
            eq(integrationProviderTestReceipts.providerId, row.id),
            eq(integrationProviderTestReceipts.version, row.version),
            eq(integrationProviderTestReceipts.outcome, "passed"),
          ),
        )
        .limit(1);
      if (!preCheckReceipt) {
        return reply.code(409).send({
          error: "not_validated",
          code: "not_validated",
          lifecycle: row.lifecycle,
          detail: "Run a passing validation test on the current draft version before publishing.",
        });
      }
      const note = parseNote((req.body ?? {}) as Record<string, unknown>);
      if ("error" in note) return reply.code(400).send(note);

      // Addendum C3: publish rolls the snapshot out to every tenant's
      // connections on this canonical id — fresh step-up, server-side.
      if (!(await verifyStepUpViaIdentity(req.headers, user, PROVIDER_STEP_UP.scope))) {
        return stepUpRequired(reply, "integration.provider.publish");
      }

      return runProviderOperation(req, reply, user, {
        capability: "integration.provider.publish",
        actionLabel: "Publish LMS provider",
        auditAction: "integration.provider.published",
        note,
        status: 200,
        idempotencyRoute: `integration.providers.publish:${row.id}`,
        mutate: async (tx) => {
          // Re-read under a row lock: the lifecycle and passing receipt checked
          // above must still hold when the snapshot is taken.
          const [current] = await tx
            .select()
            .from(integrationProviders)
            .where(eq(integrationProviders.id, row.id))
            .for("update")
            .limit(1);
          if (!current || !["VALIDATED", "PAUSED", "PUBLISHED"].includes(current.lifecycle)) {
            throw new OperationConflictError("provider changed before publish", {
              error: "not_validated",
              code: "not_validated",
              lifecycle: current?.lifecycle ?? null,
            });
          }
          const [passingReceipt] = await tx
            .select({ id: integrationProviderTestReceipts.id })
            .from(integrationProviderTestReceipts)
            .where(
              and(
                eq(integrationProviderTestReceipts.providerId, current.id),
                eq(integrationProviderTestReceipts.version, current.version),
                eq(integrationProviderTestReceipts.outcome, "passed"),
              ),
            )
            .limit(1);
          if (!passingReceipt) {
            throw new OperationConflictError("draft edited after last test", {
              error: "not_validated",
              code: "not_validated",
              lifecycle: current.lifecycle,
            });
          }

          const now = new Date();
          const snapshot = buildSnapshot(current);
          const [versionRow] = await tx
            .insert(integrationProviderVersions)
            .values({ providerId: current.id, version: current.version, snapshot, publishedBy: user.sub ?? null })
            .onConflictDoNothing({ target: [integrationProviderVersions.providerId, integrationProviderVersions.version] })
            .returning();
          const [prevPublished] = await tx
            .select()
            .from(integrationProviderVersions)
            .where(and(eq(integrationProviderVersions.providerId, current.id), sql`${integrationProviderVersions.version} < ${current.version}`))
            .orderBy(desc(integrationProviderVersions.version))
            .limit(1);

          // Impact preview: existing connections bound to this canonical id
          // and the scope delta against the previous published version.
          const [{ n: affectedConnections }] = await tx
            .select({ n: sql<number>`count(*)` })
            .from(integrationConnections)
            .where(eq(integrationConnections.connectorId, current.canonicalId));
          const prevScopes = new Set<string>(((prevPublished?.snapshot as any)?.requiredScopes ?? []).map(String));
          const nextScopes = new Set<string>((current.requiredScopes as string[]).map(String));
          const scopeDelta = {
            added: [...nextScopes].filter((s) => !prevScopes.has(s)),
            removed: [...prevScopes].filter((s) => !nextScopes.has(s)),
          };

          const resolvedVersionRow =
            versionRow ??
            (
              await tx
                .select()
                .from(integrationProviderVersions)
                .where(
                  and(
                    eq(integrationProviderVersions.providerId, current.id),
                    eq(integrationProviderVersions.version, current.version),
                  ),
                )
                .limit(1)
            )[0];

          const [updated] = await tx
            .update(integrationProviders)
            .set({
              lifecycle: "PUBLISHED",
              publishedVersionId: resolvedVersionRow?.id ?? current.publishedVersionId,
              statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
                { at: now.toISOString(), to: "PUBLISHED", actorId: user.sub ?? null, version: current.version },
              ])}::jsonb`,
              updatedAt: now,
            })
            .where(eq(integrationProviders.id, current.id))
            .returning();
          const affected = Number(affectedConnections ?? 0);
          return {
            row: updated,
            resourceId: updated.id,
            resourceName: updated.displayName,
            body: {
              provider: serialize(updated, { activeVersion: resolvedVersionRow ?? null, draftValidated: true }),
              affectedConnections: affected,
              scopeDelta,
            },
            auditDetails: {
              canonicalId: updated.canonicalId,
              version: current.version,
              publishedVersionId: resolvedVersionRow?.id ?? current.publishedVersionId ?? null,
              affectedConnections: affected,
              scopeDelta,
            },
            diff: [
              { field: "lifecycle", before: current.lifecycle, after: "PUBLISHED" },
              { field: "publishedVersion", before: prevPublished ? String(prevPublished.version) : null, after: String(current.version) },
            ],
          };
        },
      });
    },
  );

  app.post(
    "/api/platform/providers/:providerId/rollback",
    {
      schema: { body: LOOSE, response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE } },
      ...audited("integration.provider.rolled_back", {
        entityType: "integration_provider",
        entityId: (r) => String((r.params as { providerId?: string })?.providerId ?? ""),
      }),
    },
    async (req: any, reply: any) => {
      const user = await requirePlatformAdmin(req, reply);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
      const body = (req.body ?? {}) as Record<string, any>;
      const targetVersion = Number(body.targetVersion);
      if (!Number.isInteger(targetVersion) || targetVersion < 1) {
        return reply.code(400).send({ error: "targetVersion must be a positive integer", code: "invalid_target_version" });
      }
      const note = parseNote(body);
      if ("error" in note) return reply.code(400).send(note);

      const [row] = await db
        .select()
        .from(integrationProviders)
        .where(eq(integrationProviders.id, req.params.providerId))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Provider not found" });
      if (row.lifecycle === "RETIRED") {
        return reply.code(409).send({ error: "provider_retired", code: "provider_retired" });
      }
      const [targetVer] = await db
        .select()
        .from(integrationProviderVersions)
        .where(
          and(
            eq(integrationProviderVersions.providerId, row.id),
            eq(integrationProviderVersions.version, targetVersion),
          ),
        )
        .limit(1);
      if (!targetVer) {
        return reply.code(404).send({ error: "target_version_not_found", code: "target_version_not_found" });
      }

      if (!(await verifyStepUpViaIdentity(req.headers, user, PROVIDER_STEP_UP.scope))) {
        return stepUpRequired(reply, "integration.provider.publish");
      }

      return runProviderOperation(req, reply, user, {
        capability: "integration.provider.publish",
        actionLabel: "Rollback LMS provider version",
        auditAction: "integration.provider.rolled_back",
        note,
        status: 200,
        idempotencyRoute: `integration.providers.rollback:${row.id}:${targetVersion}`,
        mutate: async (tx) => {
          const [current] = await tx
            .select()
            .from(integrationProviders)
            .where(eq(integrationProviders.id, row.id))
            .for("update")
            .limit(1);
          if (!current || current.lifecycle === "RETIRED") {
            throw new OperationConflictError("provider cannot roll back", {
              error: "provider_retired",
              code: "provider_retired",
            });
          }
          const snap = (targetVer.snapshot as Record<string, any>) ?? {};
          const now = new Date();
          const newDraftVersion = Number(current.version) + 1;
          const [updated] = await tx
            .update(integrationProviders)
            .set({
              displayName: typeof snap.displayName === "string" ? snap.displayName : current.displayName,
              capabilities: Array.isArray(snap.capabilities) ? snap.capabilities : current.capabilities,
              requiredScopes: Array.isArray(snap.requiredScopes) ? snap.requiredScopes : current.requiredScopes,
              approvedOrigins: Array.isArray(snap.approvedOrigins) ? snap.approvedOrigins : current.approvedOrigins,
              availability: snap.availability ?? current.availability,
              lifecycle: "PUBLISHED",
              publishedVersionId: targetVer.id,
              version: newDraftVersion,
              statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
                {
                  at: now.toISOString(),
                  to: "PUBLISHED",
                  actorId: user.sub ?? null,
                  reason: "rolled_back",
                  restoredVersion: targetVersion,
                },
              ])}::jsonb`,
              updatedAt: now,
            })
            .where(eq(integrationProviders.id, current.id))
            .returning();

          const [{ n: affectedConnections }] = await tx
            .select({ n: sql<number>`count(*)` })
            .from(integrationConnections)
            .where(eq(integrationConnections.connectorId, current.canonicalId));
          const scopeDelta = diffSets(current.requiredScopes, snap.requiredScopes ?? []);

          return {
            row: updated,
            resourceId: updated.id,
            resourceName: updated.displayName,
            body: {
              provider: serialize(updated, { activeVersion: targetVer, draftValidated: false }),
              restoredVersion: targetVersion,
              affectedConnections: Number(affectedConnections ?? 0),
              scopeDelta,
            },
            auditDetails: {
              canonicalId: updated.canonicalId,
              restoredVersion: targetVersion,
              publishedVersionId: targetVer.id,
              affectedConnections: Number(affectedConnections ?? 0),
              scopeDelta,
            },
            diff: [
              { field: "publishedVersionId", before: current.publishedVersionId ?? null, after: targetVer.id },
              { field: "restoredVersion", before: String(current.version), after: String(targetVersion) },
            ],
          };
        },
      });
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
        if (!db) return reply.code(503).send({ error: "database unavailable", code: "temporarily_unavailable", retryable: true });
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
        const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : null;
        const [updated] = await db
          .update(integrationProviders)
          .set({
            lifecycle: t.to,
            statusEvents: sql`${integrationProviders.statusEvents} || ${JSON.stringify([
              { at: now.toISOString(), from: row.lifecycle, to: t.to, actorId: user.sub ?? null, ...(reason ? { reason } : {}) },
            ])}::jsonb`,
            updatedAt: now,
          })
          .where(eq(integrationProviders.id, row.id))
          .returning();
        const activeVersion = updated.publishedVersionId
          ? (
              await db
                .select()
                .from(integrationProviderVersions)
                .where(eq(integrationProviderVersions.id, updated.publishedVersionId))
                .limit(1)
            )[0] ?? null
          : null;
        return {
          provider: serialize(updated, { activeVersion }),
          affectedConnections: Number(affectedConnections ?? 0),
        };
      },
    );
  }
}
