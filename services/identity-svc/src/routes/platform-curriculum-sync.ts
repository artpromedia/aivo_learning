/**
 * PLATFORM curriculum source-sync administration (Global Curriculum
 * Authority Synchronization). The operational + review surface over the
 * durable sync domain (curriculum_source_connectors / sync_runs /
 * artifacts / diffs / sync_events) and the human lifecycle gates on synced
 * drafts.
 *
 * Rules enforced here (mirroring the district library flow + ADR 0013):
 *   * every route is PLATFORM_ADMIN-gated (requireCurriculumSourcesCapability), and the
 *     JWT's REAL permission set refines further: content review/approval/
 *     publication additionally require content:manage; license decisions
 *     additionally require compliance:manage — a delegated operator with a
 *     narrowed permission set cannot cross those lines;
 *   * the automated pipeline reaches NEEDS_REVIEW only. THESE routes are
 *     where humans accept a semantic diff, approve, publish, roll back —
 *     each a dated decision with a hash-chained audit record;
 *   * publication of a synced draft requires its semantic diff to be
 *     ACCEPTED by a human first, approval before publication, and the
 *     approver may not silently self-publish (two-person rule with an
 *     explicit acknowledged override, exactly like the district flow);
 *   * PUBLISHED versions stay immutable — rollback re-publishes a prior
 *     version and supersedes the current one; nothing rewrites history;
 *   * source verification stays on the EXISTING platform verification
 *     route; revoking there pauses connectors (see
 *     platform-curriculum-sources.ts) — nothing here can verify a source.
 */
import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import {
  appendAudit,
  adminAuditLog,
  auditEvents,
  curriculumSources,
  curriculumSourceArtifacts,
  curriculumSourceConnectors,
  curriculumSourceDiffs,
  curriculumSourceSyncEvents,
  curriculumSourceSyncRuns,
  curriculumVersions,
} from "@aivo/db";
import {
  Permission,
  effectivePermissions,
  hasPermission,
} from "@aivo/security";
import {
  REFRESH_CADENCE_HOURS,
  alignmentAuthorityTypeFor,
  validateSourceDescriptor,
  type CurriculumSourceDescriptor,
  type RefreshCadence,
} from "@aivo/curriculum-source-contract";
import {
  appendSyncEvent,
  computeImpactCounts,
  connectorForSource,
  registeredSourceIds,
} from "@aivo/curriculum-sync";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requireCurriculumSourcesCapability } from "./platform-curriculum-sources.js";
import { createCurriculumSyncStorage } from "../lib/curriculum-sync-storage.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

/** Permission refinement on top of the PLATFORM_ADMIN role gate. */
function payloadHasPermission(payload: any, permission: Permission): boolean {
  const explicit = Array.isArray(payload.permissions) ? payload.permissions : null;
  return hasPermission(effectivePermissions(payload.role, explicit), permission);
}

function requireRefinedPermission(payload: any, reply: any, permission: Permission): boolean {
  if (payloadHasPermission(payload, permission)) return true;
  reply.status(403).send({ error: "forbidden", requiredPermission: permission });
  return false;
}

async function auditSyncMutation(
  db: any,
  req: any,
  payload: any,
  action: string,
  resourceType: string,
  resourceId: string,
  details: Record<string, unknown>,
) {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: isUuid(payload.tenantId) ? payload.tenantId : null,
    action,
    actorId: payload.sub,
    actorEmail: payload.email,
    actorRole: payload.role,
    onBehalfOfId: null,
    resourceType,
    resourceId,
    details,
    ipAddress: req.ip ?? null,
    userAgent: (req.headers["user-agent"] as string) ?? null,
  });
}

const RUN_STATUSES = ["pending", "running", "unchanged", "succeeded", "blocked", "failed", "dead_letter"] as const;

export async function registerPlatformCurriculumSyncRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // ------------------------------------------------------------------
  // Connector list + detail
  // ------------------------------------------------------------------
  app.get("/api/platform/curriculum-sync/connectors", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const rows = await db
      .select({
        connector: curriculumSourceConnectors,
        verificationStatus: curriculumSources.verificationStatus,
      })
      .from(curriculumSourceConnectors)
      .leftJoin(
        curriculumSources,
        eq(curriculumSourceConnectors.alignmentSourceId, curriculumSources.id),
      )
      .orderBy(curriculumSourceConnectors.sourceId);
    return {
      registeredAdapters: registeredSourceIds(),
      connectors: rows.map((r: any) => ({
        ...r.connector,
        verificationStatus: r.verificationStatus ?? "unverified",
        hasRegisteredAdapter: connectorForSource(r.connector.sourceId) !== null,
      })),
    };
  });

  app.get(
    "/api/platform/curriculum-sync/connectors/:connectorId",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { connectorId } = req.params;
      if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      const [row] = await db
        .select({
          connector: curriculumSourceConnectors,
          verificationStatus: curriculumSources.verificationStatus,
        })
        .from(curriculumSourceConnectors)
        .leftJoin(
          curriculumSources,
          eq(curriculumSourceConnectors.alignmentSourceId, curriculumSources.id),
        )
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "not_found" });
      const runs = await db
        .select()
        .from(curriculumSourceSyncRuns)
        .where(eq(curriculumSourceSyncRuns.connectorId, connectorId))
        .orderBy(desc(curriculumSourceSyncRuns.createdAt))
        .limit(20);
      const diffs = await db
        .select()
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.connectorId, connectorId))
        .orderBy(desc(curriculumSourceDiffs.createdAt))
        .limit(20);
      return {
        connector: row.connector,
        verificationStatus: row.verificationStatus ?? "unverified",
        hasRegisteredAdapter: connectorForSource(row.connector.sourceId) !== null,
        recentRuns: runs,
        recentDiffs: diffs,
      };
    },
  );

  // ------------------------------------------------------------------
  // Connector create / edit
  // ------------------------------------------------------------------
  app.post("/api/platform/curriculum-sync/connectors", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const body = (req.body ?? {}) as {
      descriptor?: CurriculumSourceDescriptor;
      alignmentSourceId?: string;
    };
    const descriptor = body.descriptor;
    if (!descriptor || typeof descriptor !== "object") {
      return reply.status(400).send({ error: "descriptor_required" });
    }
    const issues = validateSourceDescriptor(descriptor);
    if (issues.length > 0) {
      return reply.status(422).send({ error: "descriptor_invalid", issues });
    }
    if (connectorForSource(descriptor.sourceId) === null) {
      return reply.status(422).send({
        error: "no_registered_adapter",
        message: `No implemented adapter for sourceId '${descriptor.sourceId}'. Implemented: ${registeredSourceIds().join(", ")}.`,
      });
    }
    const [existing] = await db
      .select({ id: curriculumSourceConnectors.id })
      .from(curriculumSourceConnectors)
      .where(eq(curriculumSourceConnectors.sourceId, descriptor.sourceId))
      .limit(1);
    if (existing) {
      return reply.status(409).send({ error: "connector_exists", connectorId: existing.id });
    }

    // Link or create the platform-level curriculum_sources row. The row is
    // ALWAYS created unverified — verification is a separate human decision
    // on the existing platform verification surface.
    let alignmentSourceId = body.alignmentSourceId;
    if (alignmentSourceId !== undefined) {
      if (!isUuid(alignmentSourceId)) return reply.status(400).send({ error: "invalid_alignment_source_id" });
      const [src] = await db
        .select({ id: curriculumSources.id, tenantId: curriculumSources.tenantId })
        .from(curriculumSources)
        .where(eq(curriculumSources.id, alignmentSourceId))
        .limit(1);
      if (!src) return reply.status(404).send({ error: "alignment_source_not_found" });
      if (src.tenantId !== null) {
        return reply.status(422).send({ error: "alignment_source_not_platform_level" });
      }
    }

    // Source row + connector land in ONE transaction so a concurrent
    // duplicate create can never strand an orphaned curriculum_sources
    // row; the unique(source_id) violation from the race resolves to the
    // same honest 409 as the pre-check.
    let connector: any;
    try {
      connector = await db.transaction(async (tx: any) => {
        let sourceRowId = alignmentSourceId;
        if (sourceRowId === undefined) {
          const [created] = await tx
            .insert(curriculumSources)
            .values({
              tenantId: null,
              authorityType: alignmentAuthorityTypeFor(descriptor.authorityType),
              authorityName: descriptor.authorityName,
              authorityRef: descriptor.sourceId,
              sourceType: "official_publication",
              sourceUrl: descriptor.sourceUrl.slice(0, 500),
              licensing: {
                rightsHolder: descriptor.license.rightsHolder,
                license: descriptor.license.licenseIdentifier,
                attribution: descriptor.license.attribution,
              },
              verificationStatus: "unverified",
              createdBy: payload.sub,
            })
            .returning({ id: curriculumSources.id });
          sourceRowId = created.id;
        }
        const [row] = await tx
          .insert(curriculumSourceConnectors)
          .values({
            sourceId: descriptor.sourceId,
            alignmentSourceId: sourceRowId,
            descriptor,
            contractVersion: descriptor.contractVersion,
            connectorKind: descriptor.connectorKind,
            jurisdiction: descriptor.jurisdiction,
            region: descriptor.region ?? null,
            frameworkCode: descriptor.frameworkCode,
            refreshCadence: descriptor.refreshCadence,
            scheduleEnabled: false,
            nextCheckAt: null,
            parserVersion: descriptor.parserVersion,
            normalizerVersion: descriptor.normalizerVersion,
            createdBy: payload.sub,
          })
          .returning();
        return row;
      });
    } catch (err: any) {
      if (String(err?.cause?.code ?? err?.code) === "23505") {
        const [existingRow] = await db
          .select({ id: curriculumSourceConnectors.id })
          .from(curriculumSourceConnectors)
          .where(eq(curriculumSourceConnectors.sourceId, descriptor.sourceId))
          .limit(1);
        return reply
          .status(409)
          .send({ error: "connector_exists", connectorId: existingRow?.id ?? null });
      }
      throw err;
    }
    alignmentSourceId = connector.alignmentSourceId;
    await appendSyncEvent(db, {
      connectorId: connector.id,
      eventType: "connector_created",
      actorId: payload.sub,
      details: { sourceId: descriptor.sourceId },
    });
    await auditSyncMutation(db, req, payload, "platform.curriculum_sync_connector_created", "curriculum_source_connector", connector.id, {
      sourceId: descriptor.sourceId,
      jurisdiction: descriptor.jurisdiction,
      frameworkCode: descriptor.frameworkCode,
      connectorKind: descriptor.connectorKind,
      alignmentSourceId,
    });
    return reply.status(201).send({ connector });
  });

  app.patch(
    "/api/platform/curriculum-sync/connectors/:connectorId",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { connectorId } = req.params;
      if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      const body = (req.body ?? {}) as { descriptor?: CurriculumSourceDescriptor };
      const descriptor = body.descriptor;
      if (!descriptor || typeof descriptor !== "object") {
        return reply.status(400).send({ error: "descriptor_required" });
      }
      const issues = validateSourceDescriptor(descriptor);
      if (issues.length > 0) {
        return reply.status(422).send({ error: "descriptor_invalid", issues });
      }
      const [existing] = await db
        .select()
        .from(curriculumSourceConnectors)
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .limit(1);
      if (!existing) return reply.status(404).send({ error: "not_found" });
      if (descriptor.sourceId !== existing.sourceId) {
        return reply.status(422).send({
          error: "source_id_immutable",
          message: "A connector's sourceId cannot change; create a new connector instead.",
        });
      }
      const [updated] = await db
        .update(curriculumSourceConnectors)
        .set({
          descriptor,
          contractVersion: descriptor.contractVersion,
          connectorKind: descriptor.connectorKind,
          jurisdiction: descriptor.jurisdiction,
          region: descriptor.region ?? null,
          frameworkCode: descriptor.frameworkCode,
          refreshCadence: descriptor.refreshCadence,
          parserVersion: descriptor.parserVersion,
          normalizerVersion: descriptor.normalizerVersion,
          // A switch to manual cadence disables self-scheduling in the
          // same write — the schedule route refuses manual+enabled, and an
          // edit must not sneak past that invariant.
          ...(descriptor.refreshCadence === "manual"
            ? { scheduleEnabled: false, nextCheckAt: null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .returning();
      await appendSyncEvent(db, {
        connectorId,
        eventType: "connector_updated",
        actorId: payload.sub,
        details: { parserVersion: descriptor.parserVersion, normalizerVersion: descriptor.normalizerVersion },
      });
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_connector_updated", "curriculum_source_connector", connectorId, {
        before: { parserVersion: existing.parserVersion, normalizerVersion: existing.normalizerVersion, refreshCadence: existing.refreshCadence },
        after: { parserVersion: descriptor.parserVersion, normalizerVersion: descriptor.normalizerVersion, refreshCadence: descriptor.refreshCadence },
      });
      return { connector: updated };
    },
  );

  // ------------------------------------------------------------------
  // Schedule enable/disable, run-now, pause/resume
  // ------------------------------------------------------------------
  app.post(
    "/api/platform/curriculum-sync/connectors/:connectorId/schedule",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { connectorId } = req.params;
      if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      const body = (req.body ?? {}) as { enabled?: boolean };
      if (typeof body.enabled !== "boolean") {
        return reply.status(400).send({ error: "enabled_boolean_required" });
      }
      const [connector] = await db
        .select()
        .from(curriculumSourceConnectors)
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .limit(1);
      if (!connector) return reply.status(404).send({ error: "not_found" });
      const cadenceHours = REFRESH_CADENCE_HOURS[connector.refreshCadence as RefreshCadence];
      if (body.enabled && cadenceHours === null) {
        return reply.status(422).send({
          error: "manual_cadence_cannot_schedule",
          message: "A manual-cadence connector never self-schedules; use run-now.",
        });
      }
      const [updated] = await db
        .update(curriculumSourceConnectors)
        .set({
          scheduleEnabled: body.enabled,
          nextCheckAt: body.enabled ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .returning();
      await appendSyncEvent(db, {
        connectorId,
        eventType: body.enabled ? "schedule_enabled" : "schedule_disabled",
        actorId: payload.sub,
      });
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_schedule", "curriculum_source_connector", connectorId, {
        enabled: body.enabled,
      });
      return { connector: updated };
    },
  );

  app.post(
    "/api/platform/curriculum-sync/connectors/:connectorId/run-now",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { connectorId } = req.params;
      if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      const [connector] = await db
        .select()
        .from(curriculumSourceConnectors)
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .limit(1);
      if (!connector) return reply.status(404).send({ error: "not_found" });
      const [active] = await db
        .select({ id: curriculumSourceSyncRuns.id, status: curriculumSourceSyncRuns.status })
        .from(curriculumSourceSyncRuns)
        .where(
          and(
            eq(curriculumSourceSyncRuns.connectorId, connectorId),
            inArray(curriculumSourceSyncRuns.status, ["pending", "running"]),
          ),
        )
        .limit(1);
      if (active) {
        return reply.status(409).send({ error: "run_already_active", runId: active.id, status: active.status });
      }
      const correlationId = randomUUID();
      const [run] = await db
        .insert(curriculumSourceSyncRuns)
        .values({
          connectorId,
          trigger: "manual",
          correlationId,
          requestedBy: payload.sub,
        })
        .returning();
      await appendSyncEvent(db, {
        connectorId,
        runId: run.id,
        eventType: "run_enqueued",
        actorId: payload.sub,
        details: { trigger: "manual" },
        correlationId,
      });
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_run_now", "curriculum_source_sync_run", run.id, {
        connectorId,
        sourceId: connector.sourceId,
      });
      return reply.status(202).send({ run });
    },
  );

  for (const action of ["pause", "resume"] as const) {
    app.post(
      `/api/platform/curriculum-sync/connectors/:connectorId/${action}`,
      async (req: any, reply: any) => {
        const payload = await requireCurriculumSourcesCapability(req, reply);
        if (!payload) return;
        const { connectorId } = req.params;
        if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
        const body = (req.body ?? {}) as { reason?: string };
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
        if (action === "pause" && !reason) {
          return reply.status(400).send({ error: "reason_required" });
        }
        const [connector] = await db
          .select()
          .from(curriculumSourceConnectors)
          .where(eq(curriculumSourceConnectors.id, connectorId))
          .limit(1);
        if (!connector) return reply.status(404).send({ error: "not_found" });
        const [updated] = await db
          .update(curriculumSourceConnectors)
          .set(
            action === "pause"
              ? {
                  paused: true,
                  pausedReason: reason,
                  pausedBy: payload.sub,
                  pausedAt: new Date(),
                  updatedAt: new Date(),
                }
              : { paused: false, pausedReason: null, pausedBy: null, pausedAt: null, updatedAt: new Date() },
          )
          .where(eq(curriculumSourceConnectors.id, connectorId))
          .returning();
        await appendSyncEvent(db, {
          connectorId,
          eventType: `connector_${action}d`,
          actorId: payload.sub,
          details: action === "pause" ? { reason } : {},
        });
        await auditSyncMutation(db, req, payload, `platform.curriculum_sync_connector_${action}d`, "curriculum_source_connector", connectorId, {
          reason: reason || null,
        });
        return { connector: updated };
      },
    );
  }

  // ------------------------------------------------------------------
  // Run history / detail / retry / dead-letter requeue
  // ------------------------------------------------------------------
  app.get("/api/platform/curriculum-sync/runs", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const q = req.query as { connectorId?: string; status?: string; limit?: string };
    const conds = [] as any[];
    if (q.connectorId) {
      if (!isUuid(q.connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      conds.push(eq(curriculumSourceSyncRuns.connectorId, q.connectorId));
    }
    if (q.status) {
      if (!(RUN_STATUSES as readonly string[]).includes(q.status)) {
        return reply.status(400).send({ error: "invalid_status", allowed: RUN_STATUSES });
      }
      conds.push(eq(curriculumSourceSyncRuns.status, q.status));
    }
    const limit = Math.min(Math.max(Number.parseInt(q.limit || "50", 10) || 50, 1), 200);
    const runs = await db
      .select()
      .from(curriculumSourceSyncRuns)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(curriculumSourceSyncRuns.createdAt))
      .limit(limit);
    return { runs };
  });

  app.get("/api/platform/curriculum-sync/runs/:runId", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const { runId } = req.params;
    if (!isUuid(runId)) return reply.status(400).send({ error: "invalid_run_id" });
    const [run] = await db
      .select()
      .from(curriculumSourceSyncRuns)
      .where(eq(curriculumSourceSyncRuns.id, runId))
      .limit(1);
    if (!run) return reply.status(404).send({ error: "not_found" });
    const events = await db
      .select()
      .from(curriculumSourceSyncEvents)
      .where(eq(curriculumSourceSyncEvents.runId, runId))
      .orderBy(curriculumSourceSyncEvents.createdAt);
    return { run, events };
  });

  for (const [action, fromStatuses] of [
    ["retry", ["failed"]],
    ["requeue", ["dead_letter"]],
  ] as const) {
    app.post(`/api/platform/curriculum-sync/runs/:runId/${action}`, async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { runId } = req.params;
      if (!isUuid(runId)) return reply.status(400).send({ error: "invalid_run_id" });
      const [run] = await db
        .select()
        .from(curriculumSourceSyncRuns)
        .where(eq(curriculumSourceSyncRuns.id, runId))
        .limit(1);
      if (!run) return reply.status(404).send({ error: "not_found" });
      if (!(fromStatuses as readonly string[]).includes(run.status)) {
        return reply.status(409).send({
          error: "invalid_state",
          message: `Only a ${fromStatuses.join("/")} run can be ${action}d; this run is ${run.status}.`,
        });
      }
      const [updated] = await db
        .update(curriculumSourceSyncRuns)
        .set({
          status: "pending",
          nextAttemptAt: new Date(),
          // A requeued dead-letter gets a fresh attempt budget; a retry
          // continues its existing chain.
          ...(action === "requeue" ? { attempts: 0 } : {}),
          errorCode: null,
          errorMeta: {},
          leaseExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(curriculumSourceSyncRuns.id, runId))
        .returning();
      await appendSyncEvent(db, {
        connectorId: run.connectorId,
        runId,
        eventType: `run_${action}d`,
        actorId: payload.sub,
      });
      await auditSyncMutation(db, req, payload, `platform.curriculum_sync_run_${action}d`, "curriculum_source_sync_run", runId, {
        previousStatus: run.status,
        previousErrorCode: run.errorCode,
      });
      return { run: updated };
    });
  }

  // ------------------------------------------------------------------
  // Artifact metadata + diff detail/document + impact
  // ------------------------------------------------------------------
  app.get("/api/platform/curriculum-sync/artifacts/:artifactId", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const { artifactId } = req.params;
    if (!isUuid(artifactId)) return reply.status(400).send({ error: "invalid_artifact_id" });
    const [artifact] = await db
      .select()
      .from(curriculumSourceArtifacts)
      .where(eq(curriculumSourceArtifacts.id, artifactId))
      .limit(1);
    if (!artifact) return reply.status(404).send({ error: "not_found" });
    return { artifact };
  });

  app.get("/api/platform/curriculum-sync/diffs/:diffId", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const { diffId } = req.params;
    if (!isUuid(diffId)) return reply.status(400).send({ error: "invalid_diff_id" });
    const [diff] = await db
      .select()
      .from(curriculumSourceDiffs)
      .where(eq(curriculumSourceDiffs.id, diffId))
      .limit(1);
    if (!diff) return reply.status(404).send({ error: "not_found" });
    return { diff };
  });

  app.get(
    "/api/platform/curriculum-sync/diffs/:diffId/document",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { diffId } = req.params;
      if (!isUuid(diffId)) return reply.status(400).send({ error: "invalid_diff_id" });
      const [diff] = await db
        .select()
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.id, diffId))
        .limit(1);
      if (!diff) return reply.status(404).send({ error: "not_found" });
      const body = await createCurriculumSyncStorage().get(diff.diffStorageKey);
      if (body === null) {
        return reply.status(503).send({ error: "diff_document_unavailable" });
      }
      reply.header("content-type", "application/json");
      return reply.send(body);
    },
  );

  app.get(
    "/api/platform/curriculum-sync/connectors/:connectorId/impact",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { connectorId } = req.params;
      if (!isUuid(connectorId)) return reply.status(400).send({ error: "invalid_connector_id" });
      const [connector] = await db
        .select({ alignmentSourceId: curriculumSourceConnectors.alignmentSourceId })
        .from(curriculumSourceConnectors)
        .where(eq(curriculumSourceConnectors.id, connectorId))
        .limit(1);
      if (!connector) return reply.status(404).send({ error: "not_found" });
      const impact = await computeImpactCounts(db, connector.alignmentSourceId);
      return { impact };
    },
  );

  // ------------------------------------------------------------------
  // Human decisions: diff review, approval, publication, rollback
  // ------------------------------------------------------------------
  app.post("/api/platform/curriculum-sync/diffs/:diffId/review", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    if (!requireRefinedPermission(payload, reply, Permission.ContentManage)) return;
    const { diffId } = req.params;
    if (!isUuid(diffId)) return reply.status(400).send({ error: "invalid_diff_id" });
    const body = (req.body ?? {}) as { decision?: string; note?: string };
    if (body.decision !== "accepted" && body.decision !== "rejected") {
      return reply.status(400).send({ error: 'decision must be "accepted" or "rejected"' });
    }
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
    if (body.decision === "rejected" && !note) {
      return reply.status(400).send({ error: "note_required", message: "A written reason is required to reject a diff." });
    }
    const [diff] = await db
      .select()
      .from(curriculumSourceDiffs)
      .where(eq(curriculumSourceDiffs.id, diffId))
      .limit(1);
    if (!diff) return reply.status(404).send({ error: "not_found" });
    if (diff.reviewState !== "pending") {
      return reply.status(409).send({ error: "already_reviewed", reviewState: diff.reviewState });
    }
    // Guarded write: the WHERE re-checks pending so two concurrent
    // reviewers cannot both win — the loser gets the honest 409.
    const [updated] = await db
      .update(curriculumSourceDiffs)
      .set({
        reviewState: body.decision,
        reviewedBy: payload.sub,
        reviewedAt: new Date(),
        reviewNote: note || null,
      })
      .where(
        and(eq(curriculumSourceDiffs.id, diffId), eq(curriculumSourceDiffs.reviewState, "pending")),
      )
      .returning();
    if (!updated) {
      const [current] = await db
        .select({ reviewState: curriculumSourceDiffs.reviewState })
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.id, diffId))
        .limit(1);
      return reply
        .status(409)
        .send({ error: "already_reviewed", reviewState: current?.reviewState ?? "unknown" });
    }
    // A rejected diff sends its candidate draft to REJECTED so the review
    // queue reflects reality (the draft cannot be approved).
    if (body.decision === "rejected") {
      await db
        .update(curriculumVersions)
        .set({ status: "REJECTED", rejectedReason: `diff_rejected: ${note}`.slice(0, 2000), updatedAt: new Date() })
        .where(
          and(
            eq(curriculumVersions.id, diff.candidateVersionId),
            eq(curriculumVersions.status, "NEEDS_REVIEW"),
          ),
        );
    }
    await appendSyncEvent(db, {
      connectorId: diff.connectorId,
      runId: diff.runId,
      eventType: `diff_${body.decision}`,
      actorId: payload.sub,
      details: { diffId, note: note || null },
    });
    await auditSyncMutation(db, req, payload, "platform.curriculum_sync_diff_reviewed", "curriculum_source_diff", diffId, {
      decision: body.decision,
      note: note || null,
      candidateVersionId: diff.candidateVersionId,
    });
    return { diff: updated };
  });

  /**
   * Load a platform-level (tenant NULL) SYNCED version. Versions from any
   * other pipeline are invisible to these routes — the district/teacher
   * surfaces own their own lifecycles.
   */
  async function loadSyncedVersion(versionId: string): Promise<any | null> {
    const [version] = await db
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId))
      .limit(1);
    if (!version || version.tenantId !== null) return null;
    const provenance = (version.provenance ?? {}) as Record<string, unknown>;
    if (provenance.pipeline !== "curriculum-source-sync") return null;
    return version;
  }

  app.post(
    "/api/platform/curriculum-sync/versions/:versionId/approve",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      if (!requireRefinedPermission(payload, reply, Permission.ContentManage)) return;
      const { versionId } = req.params;
      if (!isUuid(versionId)) return reply.status(400).send({ error: "invalid_version_id" });
      const version = await loadSyncedVersion(versionId);
      if (!version) return reply.status(404).send({ error: "not_found" });
      if (version.status === "APPROVED") {
        return { versionId, status: "APPROVED", alreadyInState: true };
      }
      if (version.status !== "NEEDS_REVIEW") {
        return reply.status(409).send({ error: `A ${version.status} version cannot be approved.` });
      }
      // A synced draft's semantic diff must be ACCEPTED by a human first —
      // and the gate FAILS CLOSED: a synced draft with no diff row at all
      // (which the engine never produces, but a partial migration or manual
      // row could) is unapprovable rather than silently gate-free.
      const [diff] = await db
        .select()
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.candidateVersionId, versionId))
        .limit(1);
      if (!diff) {
        return reply.status(409).send({
          error: "diff_missing",
          message:
            "No semantic diff exists for this synced draft — it cannot be approved. Re-run the sync to produce one.",
        });
      }
      if (diff.reviewState !== "accepted") {
        return reply.status(409).send({
          error: "diff_not_accepted",
          message: "The semantic diff for this draft must be reviewed and accepted before approval.",
          diffId: diff.id,
          reviewState: diff.reviewState,
        });
      }
      const now = new Date();
      await db
        .update(curriculumVersions)
        .set({ status: "APPROVED", approvedAt: now, approvedBy: payload.sub, updatedAt: now })
        .where(eq(curriculumVersions.id, versionId));
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_version_approved", "curriculum_version", versionId, {
        title: version.title,
        subject: version.subject,
        diffId: diff?.id ?? null,
      });
      return { versionId, status: "APPROVED" };
    },
  );

  app.post(
    "/api/platform/curriculum-sync/versions/:versionId/publish",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      if (!requireRefinedPermission(payload, reply, Permission.ContentManage)) return;
      const { versionId } = req.params;
      if (!isUuid(versionId)) return reply.status(400).send({ error: "invalid_version_id" });
      const body = (req.body ?? {}) as {
        effectiveFrom?: string;
        effectiveTo?: string;
        changeSummary?: string;
        secondApproval?: boolean;
      };
      const version = await loadSyncedVersion(versionId);
      if (!version) return reply.status(404).send({ error: "not_found" });
      if (!["APPROVED", "PUBLISHED", "SUPERSEDED"].includes(version.status)) {
        return reply.status(409).send({
          error: `A ${version.status} version cannot be published — it must be approved first.`,
          code: "not_approved",
        });
      }
      // Two-person rule (as in the district flow): the approver may not
      // also publish without an explicit acknowledged override.
      const sameActor = version.approvedBy != null && version.approvedBy === payload.sub;
      if (sameActor && body.secondApproval !== true) {
        return reply.status(409).send({
          error:
            "You approved this version. Publishing also requires a second operator, or an explicit second-approval acknowledgement.",
          code: "second_approval_required",
        });
      }
      const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
      // A RE-publish (already-PUBLISHED version) keeps its existing window
      // unless the caller explicitly passes new dates — a bare re-publish
      // must never silently clear effectiveTo or move effectiveFrom.
      const effectiveFrom =
        typeof body.effectiveFrom === "string" && DATE_RE.test(body.effectiveFrom)
          ? body.effectiveFrom
          : (version.effectiveFrom ?? new Date().toISOString().slice(0, 10));
      const effectiveTo =
        typeof body.effectiveTo === "string" && DATE_RE.test(body.effectiveTo)
          ? body.effectiveTo
          : (version.effectiveTo ?? null);

      const now = new Date();
      const provenance = (version.provenance ?? {}) as Record<string, unknown>;
      // Supersede the previously published synced version for this
      // (source, subject) — platform-level rows only (tenant NULL); the
      // prior row stays immutable, only its status moves; historical lesson
      // provenance keeps pointing at it forever.
      const prior = await db
        .select({ id: curriculumVersions.id })
        .from(curriculumVersions)
        .where(
          and(
            eq(curriculumVersions.sourceId, version.sourceId),
            eq(curriculumVersions.subject, version.subject),
            eq(curriculumVersions.status, "PUBLISHED"),
            sql`${curriculumVersions.tenantId} IS NULL`,
          ),
        );
      const supersededIds = prior.map((p: any) => p.id).filter((id: string) => id !== versionId);
      if (supersededIds.length > 0) {
        await db
          .update(curriculumVersions)
          .set({ status: "SUPERSEDED", updatedAt: now })
          .where(inArray(curriculumVersions.id, supersededIds));
      }
      await db
        .update(curriculumVersions)
        .set({
          status: "PUBLISHED",
          publishedAt: version.publishedAt ?? now,
          publishedBy: version.publishedBy ?? payload.sub,
          effectiveFrom,
          effectiveTo,
          changeSummary: body.changeSummary
            ? String(body.changeSummary).slice(0, 2000)
            : version.changeSummary,
          supersedesVersionId: version.supersedesVersionId ?? supersededIds[0] ?? null,
          updatedAt: now,
        })
        .where(eq(curriculumVersions.id, versionId));

      const connectorId = typeof provenance.connectorId === "string" ? provenance.connectorId : null;
      if (connectorId) {
        await appendSyncEvent(db, {
          connectorId,
          eventType: "version_published",
          actorId: payload.sub,
          details: { versionId, supersededIds, effectiveFrom },
        });
      }
      // The shared versioned publication event (durable audit-events
      // record, same channel the family/district publish flows use).
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: null,
        userId: payload.sub,
        onBehalfOfId: null,
        eventType: "CURRICULUM_VERSION_PUBLISHED",
        resourceType: "platform_curriculum",
        resourceId: versionId,
        details: {
          pipeline: "curriculum-source-sync",
          subject: version.subject,
          sourceId: provenance.sourceId ?? null,
          artifactSha256: provenance.artifactSha256 ?? null,
          parserVersion: provenance.parserVersion ?? null,
          upstreamVersion: provenance.upstreamVersion ?? null,
          attribution: provenance.attribution ?? null,
          supersededVersionIds: supersededIds,
          effectiveFrom,
          effectiveTo,
        },
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
      });
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_version_published", "curriculum_version", versionId, {
        title: version.title,
        subject: version.subject,
        effectiveFrom,
        effectiveTo,
        supersededVersionIds: supersededIds,
        sameActorApproveAndPublish: sameActor,
        secondApprovalAcknowledged: sameActor ? body.secondApproval === true : null,
      });
      return { published: true, versionId, supersededVersionIds: supersededIds, effectiveFrom };
    },
  );

  app.post(
    "/api/platform/curriculum-sync/versions/:versionId/rollback",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      if (!requireRefinedPermission(payload, reply, Permission.ContentManage)) return;
      const { versionId } = req.params;
      if (!isUuid(versionId)) return reply.status(400).send({ error: "invalid_version_id" });
      const body = (req.body ?? {}) as { toVersionId?: string; reason?: string };
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
      if (!reason) return reply.status(400).send({ error: "reason_required" });
      if (!isUuid(body.toVersionId)) return reply.status(400).send({ error: "invalid_to_version_id" });

      const current = await loadSyncedVersion(versionId);
      if (!current) return reply.status(404).send({ error: "not_found" });
      if (current.status !== "PUBLISHED") {
        return reply.status(409).send({ error: `Only a PUBLISHED version can be rolled back; this one is ${current.status}.` });
      }
      const target = await loadSyncedVersion(body.toVersionId!);
      if (!target) return reply.status(404).send({ error: "target_not_found" });
      if (target.sourceId !== current.sourceId || target.subject !== current.subject) {
        return reply.status(422).send({
          error: "target_mismatch",
          message: "Rollback target must be a prior version of the same source and subject.",
        });
      }
      // Only a PREVIOUSLY PUBLISHED version is a rollback target. An
      // APPROVED-but-never-published version would make "rollback" a first
      // publication that skips the two-person rule — that path must go
      // through the publish route instead.
      if (target.status !== "SUPERSEDED" || target.publishedAt === null) {
        return reply.status(409).send({
          error: `Rollback target must be a SUPERSEDED, previously published version; it is ${target.status}${target.publishedAt === null ? " (never published)" : ""}. A never-published version must go through the publish route with its own approvals.`,
        });
      }
      const now = new Date();
      await db
        .update(curriculumVersions)
        .set({ status: "SUPERSEDED", updatedAt: now })
        .where(eq(curriculumVersions.id, versionId));
      await db
        .update(curriculumVersions)
        .set({
          status: "PUBLISHED",
          publishedAt: target.publishedAt ?? now,
          publishedBy: target.publishedBy ?? payload.sub,
          updatedAt: now,
        })
        .where(eq(curriculumVersions.id, body.toVersionId!));
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: null,
        userId: payload.sub,
        onBehalfOfId: null,
        eventType: "CURRICULUM_VERSION_PUBLISHED",
        resourceType: "platform_curriculum",
        resourceId: body.toVersionId!,
        details: {
          pipeline: "curriculum-source-sync",
          rollback: true,
          rolledBackFrom: versionId,
          reason,
          subject: current.subject,
        },
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
      });
      await auditSyncMutation(db, req, payload, "platform.curriculum_sync_version_rolled_back", "curriculum_version", versionId, {
        toVersionId: body.toVersionId,
        reason,
        subject: current.subject,
      });
      return { rolledBack: true, fromVersionId: versionId, toVersionId: body.toVersionId };
    },
  );

  // ------------------------------------------------------------------
  // License review queue, stale-source report, coverage
  // ------------------------------------------------------------------
  app.get("/api/platform/curriculum-sync/license-review", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    if (!requireRefinedPermission(payload, reply, Permission.ComplianceRead)) return;
    const horizonDays = Math.min(
      Math.max(Number.parseInt((req.query as any).horizonDays || "90", 10) || 90, 1),
      365,
    );
    const connectors = await db.select().from(curriculumSourceConnectors);
    const today = new Date().toISOString().slice(0, 10);
    const horizon = new Date(Date.now() + horizonDays * 86_400_000).toISOString().slice(0, 10);
    const rows = connectors.map((c: any) => {
      const license = (c.descriptor as CurriculumSourceDescriptor).license;
      const until = license.licenseEffectiveUntil;
      const state =
        license.licenseIdentifier === "rights-not-established"
          ? "rights_not_established"
          : until !== undefined && until < today
            ? "expired"
            : until !== undefined && until <= horizon
              ? "expiring"
              : license.licenseEffectiveFrom > today
                ? "not_yet_effective"
                : "current";
      return {
        connectorId: c.id,
        sourceId: c.sourceId,
        jurisdiction: c.jurisdiction,
        licenseIdentifier: license.licenseIdentifier,
        rightsHolder: license.rightsHolder,
        instructionalUseAllowed: license.instructionalUseAllowed,
        modelTrainingUseAllowed: license.modelTrainingUseAllowed,
        licenseEffectiveFrom: license.licenseEffectiveFrom,
        licenseEffectiveUntil: until ?? null,
        agreementReference: license.agreementReference ?? null,
        state,
      };
    });
    return {
      horizonDays,
      needsAttention: rows.filter((r: any) => r.state !== "current"),
      current: rows.filter((r: any) => r.state === "current"),
    };
  });

  app.get("/api/platform/curriculum-sync/stale", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const connectors = await db
      .select({
        connector: curriculumSourceConnectors,
        verificationStatus: curriculumSources.verificationStatus,
      })
      .from(curriculumSourceConnectors)
      .leftJoin(
        curriculumSources,
        eq(curriculumSourceConnectors.alignmentSourceId, curriculumSources.id),
      );
    const now = Date.now();
    const report = connectors.map((row: any) => {
      const c = row.connector;
      const cadenceHours = REFRESH_CADENCE_HOURS[c.refreshCadence as RefreshCadence];
      // Stale = no successful check inside 1.5x the cadence window (the
      // scheduling package's freshness convention), or repeated failures.
      const slaMs = cadenceHours === null ? null : cadenceHours * 3_600_000 * 1.5;
      const lastChecked = c.lastCheckedAt ? new Date(c.lastCheckedAt).getTime() : null;
      const staleBySla =
        slaMs !== null && c.scheduleEnabled && !c.paused
          ? lastChecked === null || now - lastChecked > slaMs
          : false;
      return {
        connectorId: c.id,
        sourceId: c.sourceId,
        jurisdiction: c.jurisdiction,
        verificationStatus: row.verificationStatus ?? "unverified",
        scheduleEnabled: c.scheduleEnabled,
        paused: c.paused,
        refreshCadence: c.refreshCadence,
        lastCheckedAt: c.lastCheckedAt,
        lastChangedAt: c.lastChangedAt,
        consecutiveFailures: c.consecutiveFailures,
        staleBySla,
        failing: c.consecutiveFailures >= 3,
      };
    });
    return {
      stale: report.filter((r: any) => r.staleBySla || r.failing),
      healthy: report.filter((r: any) => !r.staleBySla && !r.failing),
    };
  });

  app.get("/api/platform/curriculum-sync/coverage", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const connectors = await db
      .select({
        connector: curriculumSourceConnectors,
        verificationStatus: curriculumSources.verificationStatus,
      })
      .from(curriculumSourceConnectors)
      .leftJoin(
        curriculumSources,
        eq(curriculumSourceConnectors.alignmentSourceId, curriculumSources.id),
      );
    const coverage = [] as any[];
    for (const row of connectors) {
      const c = row.connector;
      const descriptor = c.descriptor as CurriculumSourceDescriptor;
      const versionRows = await db
        .select({
          status: curriculumVersions.status,
          subject: curriculumVersions.subject,
          n: sql<number>`COUNT(*)`,
        })
        .from(curriculumVersions)
        .where(
          and(
            eq(curriculumVersions.sourceId, c.alignmentSourceId),
            sql`${curriculumVersions.provenance} ->> 'connectorId' = ${c.id}`,
          ),
        )
        .groupBy(curriculumVersions.status, curriculumVersions.subject);
      const bySubject: Record<string, Record<string, number>> = {};
      for (const v of versionRows) {
        bySubject[v.subject] = bySubject[v.subject] ?? {};
        bySubject[v.subject]![v.status] = Number(v.n);
      }
      coverage.push({
        connectorId: c.id,
        sourceId: c.sourceId,
        jurisdiction: c.jurisdiction,
        region: c.region,
        frameworkCode: c.frameworkCode,
        subjectScope: descriptor.subjectScope,
        nativeGradeScheme: descriptor.nativeGradeScheme,
        verificationStatus: row.verificationStatus ?? "unverified",
        paused: c.paused,
        scheduleEnabled: c.scheduleEnabled,
        licenseIdentifier: descriptor.license.licenseIdentifier,
        versionsBySubject: bySubject,
      });
    }
    return { coverage };
  });

  // ------------------------------------------------------------------
  // Review queue (synced drafts needing human eyes)
  // ------------------------------------------------------------------
  app.get("/api/platform/curriculum-sync/review-queue", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;
    const diffs = await db
      .select()
      .from(curriculumSourceDiffs)
      .where(eq(curriculumSourceDiffs.reviewState, "pending"))
      .orderBy(curriculumSourceDiffs.createdAt)
      .limit(100);
    const versionIds = diffs.map((d: any) => d.candidateVersionId);
    const versions =
      versionIds.length > 0
        ? await db
            .select({
              id: curriculumVersions.id,
              title: curriculumVersions.title,
              subject: curriculumVersions.subject,
              status: curriculumVersions.status,
              versionNumber: curriculumVersions.versionNumber,
            })
            .from(curriculumVersions)
            .where(inArray(curriculumVersions.id, versionIds))
        : [];
    const versionById = new Map(versions.map((v: any) => [v.id, v]));
    return {
      queue: diffs.map((d: any) => ({
        diff: d,
        candidateVersion: versionById.get(d.candidateVersionId) ?? null,
      })),
    };
  });
}
