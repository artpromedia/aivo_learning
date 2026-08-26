/**
 * PLATFORM curriculum source registry administration (GEN-ED Curriculum
 * Alignment, ADR 0013). The write-side companion to the read-only
 * /api/platform/curriculum-ops feed: platform operators record the DATED
 * HUMAN DECISION on each curriculum_sources row (verified / disputed /
 * revoked — never automated, never inferred) and maintain its licensing
 * metadata (rights holder, licence, attribution) once a real licensed
 * source is onboarded.
 *
 * Domain rules enforced here:
 *   * verification is a dated human decision — every status write stamps
 *     verified_at + verified_by from the authenticated operator; there is
 *     no path that flips status without an actor;
 *   * dispute/revoke require a written reason (goes to the hash-chained
 *     admin audit log, not just the row);
 *   * revoking a source with LIVE assignments is refused (409) unless the
 *     operator explicitly ends them in the same decision — learners are
 *     never silently left resolving content from a revoked source, and
 *     assignments are never silently ended;
 *   * ending records ended_by/ended_reason per assignment (same shape the
 *     district end/rollback flow writes), so downstream provenance stays
 *     intact — historical sessions keep the version they used;
 *   * licensing metadata is validated field-by-field (no free-form blob
 *     growth) and every change is audited with before/after.
 *
 * PLATFORM_ADMIN only, cross-tenant by design (the source registry is a
 * platform concern); tenant-bound admins keep using /api/district/*.
 */
import { FastifyInstance } from "fastify";
import {
  curriculumSources,
  curriculumDocuments,
  curriculumVersions,
  curriculumAssignments,
  curriculumSourceConnectors,
  users,
  appendAudit,
  adminAuditLog,
} from "@aivo/db";
import { requirePlatformCapability } from "../lib/platform-authz.js";
import { and, count, desc, eq, ilike, inArray } from "drizzle-orm";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
const todayIso = () => new Date().toISOString().slice(0, 10);

const VERIFICATION_STATUSES = ["unverified", "verified", "disputed", "revoked"] as const;
type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** Statuses whose assignments still influence the resolver. */
const LIVE_ASSIGNMENT = ["active", "scheduled"] as const;

/**
 * Licensing metadata contract. Everything optional; values validated so the
 * jsonb column stays a flat, typed record instead of a free-form blob.
 */
const LICENSING_FIELDS: Record<string, { maxLen: number }> = {
  rightsHolder: { maxLen: 255 },
  license: { maxLen: 255 },
  licenseUrl: { maxLen: 500 },
  attribution: { maxLen: 500 },
  expiresAt: { maxLen: 10 }, // YYYY-MM-DD
  notes: { maxLen: 2000 },
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Shared gate for /api/platform/* curriculum routes (also used by the
 * curriculum-ops feed in district-curriculum-library.ts and the sync
 * console routes). Authorized through the canonical platform capability
 * policy: `curriculumSources.manage` is a DOCUMENTED super-admin-only
 * capability (@aivo/security platform-capabilities) — the global
 * curriculum authority speaks for every tenant's curriculum at once, so
 * it stays with the wildcard until the ingestion-review workflow gets its
 * own operator seat. The JWT — never a caller-supplied header — is the
 * authority, and denials emit the structured platform_authz_denied event.
 */
export async function requireCurriculumSourcesCapability(
  req: any,
  reply: any,
): Promise<any | null> {
  return requirePlatformCapability(req, reply, "curriculumSources.manage");
}

async function auditPlatformMutation(
  db: any,
  req: any,
  payload: any,
  action: string,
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
    resourceType: "curriculum_source",
    resourceId,
    details,
    ipAddress: req.ip ?? null,
    userAgent: (req.headers["user-agent"] as string) ?? null,
  });
}

export async function registerPlatformCurriculumSourceRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * Cross-tenant source registry list. Filters: verification status,
   * authority type, name search. Each row carries document/version/live-
   * assignment counts so the operator sees the blast radius of a decision
   * before making it.
   */
  app.get("/api/platform/curriculum-sources", async (req: any, reply: any) => {
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;

    const q = req.query as {
      status?: string;
      authorityType?: string;
      q?: string;
      limit?: string;
    };
    const conds = [];
    if (q.status) {
      if (!(VERIFICATION_STATUSES as readonly string[]).includes(q.status)) {
        return reply.status(400).send({ error: "invalid_status" });
      }
      conds.push(eq(curriculumSources.verificationStatus, q.status));
    }
    if (q.authorityType) conds.push(eq(curriculumSources.authorityType, q.authorityType));
    if (q.q && q.q.trim().length >= 2) {
      conds.push(ilike(curriculumSources.authorityName, `%${q.q.trim().slice(0, 100)}%`));
    }
    const limit = Math.min(Math.max(Number.parseInt(q.limit || "100", 10) || 100, 1), 200);

    const rows = await db
      .select({
        id: curriculumSources.id,
        tenantId: curriculumSources.tenantId,
        authorityType: curriculumSources.authorityType,
        authorityName: curriculumSources.authorityName,
        authorityRef: curriculumSources.authorityRef,
        sourceType: curriculumSources.sourceType,
        sourceUrl: curriculumSources.sourceUrl,
        licensing: curriculumSources.licensing,
        verificationStatus: curriculumSources.verificationStatus,
        verifiedAt: curriculumSources.verifiedAt,
        verifiedBy: curriculumSources.verifiedBy,
        verifierEmail: users.email,
        createdAt: curriculumSources.createdAt,
        updatedAt: curriculumSources.updatedAt,
      })
      .from(curriculumSources)
      .leftJoin(users, eq(curriculumSources.verifiedBy, users.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(curriculumSources.updatedAt))
      .limit(limit);

    const ids = rows.map((r: any) => r.id);
    const docCounts: Record<string, number> = {};
    const versionCounts: Record<string, number> = {};
    const publishedCounts: Record<string, number> = {};
    const liveAssignmentCounts: Record<string, number> = {};
    if (ids.length > 0) {
      for (const r of await db
        .select({ sourceId: curriculumDocuments.sourceId, n: count() })
        .from(curriculumDocuments)
        .where(inArray(curriculumDocuments.sourceId, ids))
        .groupBy(curriculumDocuments.sourceId)) {
        docCounts[r.sourceId] = Number(r.n);
      }
      for (const r of await db
        .select({ sourceId: curriculumVersions.sourceId, status: curriculumVersions.status, n: count() })
        .from(curriculumVersions)
        .where(inArray(curriculumVersions.sourceId, ids))
        .groupBy(curriculumVersions.sourceId, curriculumVersions.status)) {
        versionCounts[r.sourceId] = (versionCounts[r.sourceId] ?? 0) + Number(r.n);
        if (r.status === "PUBLISHED" || r.status === "SCHEDULED") {
          publishedCounts[r.sourceId] = (publishedCounts[r.sourceId] ?? 0) + Number(r.n);
        }
      }
      for (const r of await db
        .select({ sourceId: curriculumVersions.sourceId, n: count() })
        .from(curriculumAssignments)
        .innerJoin(
          curriculumVersions,
          eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id),
        )
        .where(
          and(
            inArray(curriculumVersions.sourceId, ids),
            inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
          ),
        )
        .groupBy(curriculumVersions.sourceId)) {
        liveAssignmentCounts[r.sourceId] = Number(r.n);
      }
    }

    return {
      sources: rows.map((r: any) => ({
        ...r,
        documents: docCounts[r.id] ?? 0,
        versions: versionCounts[r.id] ?? 0,
        publishedVersions: publishedCounts[r.id] ?? 0,
        liveAssignments: liveAssignmentCounts[r.id] ?? 0,
      })),
    };
  });

  /**
   * Record the dated human verification decision on a source.
   * Body: { status, note?, endActiveAssignments? }.
   *   * disputed/revoked require a note (the human reason is part of the
   *     decision, not optional color);
   *   * revoked + live assignments → 409 unless endActiveAssignments=true,
   *     which end-dates them with ended_by/ended_reason in the same commit.
   */
  app.patch(
    "/api/platform/curriculum-sources/:sourceId/verification",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { sourceId } = req.params as { sourceId: string };
      if (!isUuid(sourceId)) return reply.status(400).send({ error: "invalid_source_id" });

      const body = (req.body ?? {}) as {
        status?: string;
        note?: string;
        endActiveAssignments?: boolean;
      };
      const status = body.status as VerificationStatus;
      if (!(VERIFICATION_STATUSES as readonly string[]).includes(status)) {
        return reply.status(400).send({ error: "invalid_status", allowed: VERIFICATION_STATUSES });
      }
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
      if ((status === "disputed" || status === "revoked") && !note) {
        return reply
          .status(400)
          .send({ error: "note_required", message: `A written reason is required to mark a source ${status}.` });
      }

      const [source] = await db
        .select()
        .from(curriculumSources)
        .where(eq(curriculumSources.id, sourceId))
        .limit(1);
      if (!source) return reply.status(404).send({ error: "not_found" });

      // Blast radius: live assignments hanging off this source's versions.
      const versionRows = await db
        .select({ id: curriculumVersions.id })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.sourceId, sourceId));
      const versionIds = versionRows.map((v: any) => v.id);
      let liveAssignments: any[] = [];
      if (versionIds.length > 0) {
        liveAssignments = await db
          .select({ id: curriculumAssignments.id })
          .from(curriculumAssignments)
          .where(
            and(
              inArray(curriculumAssignments.curriculumVersionId, versionIds),
              inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
            ),
          );
      }

      let endedAssignmentIds: string[] = [];
      if (status === "revoked" && liveAssignments.length > 0) {
        if (!body.endActiveAssignments) {
          return reply.status(409).send({
            error: "active_assignments",
            message:
              "This source still backs live curriculum assignments. Pass endActiveAssignments=true to end them as part of the revocation.",
            liveAssignments: liveAssignments.length,
          });
        }
        endedAssignmentIds = liveAssignments.map((a: any) => a.id);
        await db
          .update(curriculumAssignments)
          .set({
            status: "ended",
            effectiveTo: todayIso(),
            endedBy: payload.sub,
            endedReason: `source_revoked: ${note}`.slice(0, 500),
            updatedAt: new Date(),
          } as any)
          .where(inArray(curriculumAssignments.id, endedAssignmentIds));
      }

      const [updated] = await db
        .update(curriculumSources)
        .set({
          verificationStatus: status,
          verifiedAt: new Date(),
          verifiedBy: payload.sub,
          updatedAt: new Date(),
        } as any)
        .where(eq(curriculumSources.id, sourceId))
        .returning();

      // Global Curriculum Authority Synchronization: revoking (or
      // disputing) a source also PAUSES any sync connector feeding from it,
      // so no scheduled run can fetch for a revoked authority. The engine
      // independently fails closed on the verification state — this pause
      // makes the operator decision visible on the connector itself.
      let pausedConnectors = 0;
      if (status === "revoked" || status === "disputed") {
        const pausedRows = await db
          .update(curriculumSourceConnectors)
          .set({
            paused: true,
            pausedReason: `source_${status}: ${note}`.slice(0, 2000),
            pausedBy: payload.sub,
            pausedAt: new Date(),
            scheduleEnabled: false,
            nextCheckAt: null,
            updatedAt: new Date(),
          } as any)
          .where(eq(curriculumSourceConnectors.alignmentSourceId, sourceId))
          .returning({ id: curriculumSourceConnectors.id });
        pausedConnectors = pausedRows.length;
        // The sync-event ledger narrates every pause, this one included —
        // the connector timeline must not have an invisible operator action.
        const { curriculumSourceSyncEvents } = await import("@aivo/db");
        for (const row of pausedRows) {
          await db.insert(curriculumSourceSyncEvents).values({
            connectorId: row.id,
            eventType: "connector_paused",
            actorId: payload.sub,
            details: { reason: `source_${status}`, note },
          });
        }
      }

      await auditPlatformMutation(
        db,
        req,
        payload,
        "platform.curriculum_source_verification",
        sourceId,
        {
          from: source.verificationStatus,
          to: status,
          note: note || null,
          authorityName: source.authorityName,
          authorityType: source.authorityType,
          sourceTenantId: source.tenantId,
          endedAssignments: endedAssignmentIds.length,
          pausedConnectors,
        },
      );

      return {
        source: updated,
        endedAssignments: endedAssignmentIds.length,
        pausedConnectors,
      };
    },
  );

  /**
   * Maintain licensing metadata (rights holder, licence, attribution …) on a
   * source. Field-validated replace: unknown keys are rejected rather than
   * silently stored, so the jsonb stays a typed record.
   */
  app.patch(
    "/api/platform/curriculum-sources/:sourceId/licensing",
    async (req: any, reply: any) => {
      const payload = await requireCurriculumSourcesCapability(req, reply);
      if (!payload) return;
      const { sourceId } = req.params as { sourceId: string };
      if (!isUuid(sourceId)) return reply.status(400).send({ error: "invalid_source_id" });

      const body = (req.body ?? {}) as { licensing?: Record<string, unknown> };
      if (!body.licensing || typeof body.licensing !== "object" || Array.isArray(body.licensing)) {
        return reply.status(400).send({ error: "licensing_object_required" });
      }
      const cleaned: Record<string, string> = {};
      for (const [key, raw] of Object.entries(body.licensing)) {
        if (!(key in LICENSING_FIELDS)) {
          return reply
            .status(400)
            .send({ error: "unknown_field", field: key, allowed: Object.keys(LICENSING_FIELDS) });
        }
        if (raw == null || raw === "") continue; // omitted/cleared fields drop out
        if (typeof raw !== "string") {
          return reply.status(400).send({ error: "invalid_field", field: key });
        }
        const value = raw.trim().slice(0, LICENSING_FIELDS[key].maxLen);
        if (key === "expiresAt" && !DATE_RE.test(value)) {
          return reply.status(400).send({ error: "invalid_field", field: key, expected: "YYYY-MM-DD" });
        }
        if (key === "licenseUrl" && !/^https?:\/\//.test(value)) {
          return reply.status(400).send({ error: "invalid_field", field: key, expected: "http(s) URL" });
        }
        if (value) cleaned[key] = value;
      }

      const [source] = await db
        .select()
        .from(curriculumSources)
        .where(eq(curriculumSources.id, sourceId))
        .limit(1);
      if (!source) return reply.status(404).send({ error: "not_found" });

      const [updated] = await db
        .update(curriculumSources)
        .set({ licensing: cleaned, updatedAt: new Date() } as any)
        .where(eq(curriculumSources.id, sourceId))
        .returning();

      await auditPlatformMutation(
        db,
        req,
        payload,
        "platform.curriculum_source_licensing",
        sourceId,
        {
          before: source.licensing ?? {},
          after: cleaned,
          authorityName: source.authorityName,
          sourceTenantId: source.tenantId,
        },
      );

      return { source: updated };
    },
  );
}
